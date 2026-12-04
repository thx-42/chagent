import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import { createApp } from "../app.ts";
import { passkey } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import type { TrustProxy } from "../env.ts";
import { createAuth } from "./auth.ts";
import { createSetup } from "./setup.ts";
import { issueToken } from "./setup-token.ts";
import {
  createBrowser,
  registerPasskey,
  signInWithPasskey,
} from "./testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "./testing/software-authenticator.ts";

const origin = "https://chagent.example.test";
const limited = "/api/auth/passkey/generate-authenticate-options";
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  testDb = await createTestDatabase();
});

afterEach(async () => {
  await testDb.cleanup();
});

function createServer(trustProxy?: TrustProxy) {
  const setup = createSetup(testDb.db);
  const auth = createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
    registration: setup.gate,
  });
  return createApp({ auth, setup, ...(trustProxy && { trustProxy }) });
}

async function install(app: ReturnType<typeof createServer>) {
  const browser = createBrowser(app, origin);
  const response = await browser.post("/api/setup", {
    token: issueToken(testDb.db, "setup"),
    handle: "teo",
    displayName: "Teo",
  });
  const { context } = z
    .object({ context: z.string() })
    .parse(await response.json());
  const authenticator = createSoftwareAuthenticator(origin);
  const registered = await registerPasskey(browser, authenticator, context);
  expect(registered.status).toBe(200);
  return { browser, authenticator, registered };
}

/** Calls a rate-limited route until it is refused, from a given socket. */
async function hammer(
  app: ReturnType<typeof createServer>,
  socket: string,
  forwarded: (attempt: number) => string,
): Promise<number> {
  let status = 200;
  for (let attempt = 0; attempt < 25 && status !== 429; attempt += 1) {
    const response = await app.request(
      limited,
      { headers: { "x-forwarded-for": forwarded(attempt) } },
      { incoming: { socket: { remoteAddress: socket } } },
    );
    status = response.status;
  }
  return status;
}

test("sends strict security headers", async () => {
  const response = await createServer().request("/api/health");
  const policy = response.headers.get("content-security-policy");
  expect(policy).toContain("default-src 'self'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(response.headers.get("strict-transport-security")).toContain(
    "max-age=",
  );
});

test("sets a Secure, HttpOnly, SameSite=Lax session cookie", async () => {
  const { registered } = await install(createServer());
  const cookie = registered.headers
    .getSetCookie()
    .find((value) => value.includes("session_token"));
  expect(cookie).toMatch(/; Secure/);
  expect(cookie).toMatch(/; HttpOnly/);
  expect(cookie).toMatch(/; SameSite=Lax/);
});

test("does not let a forged header escape the rate limit", async () => {
  const status = await hammer(
    createServer(),
    "192.0.2.1",
    (attempt) => `198.51.100.${attempt}`,
  );
  expect(status).toBe(429);
});

test("separates clients behind a trusted proxy", async () => {
  const app = createServer({ kind: "x-forwarded-for", hops: 1 });
  const spread = await hammer(
    app,
    "192.0.2.2",
    (attempt) => `203.0.113.9, 198.51.100.${attempt + 100}`,
  );
  expect(spread).toBe(200);
  const single = await hammer(
    app,
    "192.0.2.2",
    (attempt) => `198.51.100.${attempt}, 203.0.113.50`,
  );
  expect(single).toBe(429);
});

test("lists signed-in devices and revokes one", async () => {
  const app = createServer();
  const { browser, authenticator } = await install(app);
  const phone = createBrowser(app, origin);
  expect((await signInWithPasskey(phone, authenticator)).status).toBe(200);
  const current = z
    .object({ session: z.object({ token: z.string() }) })
    .parse(await (await phone.get("/api/auth/get-session")).json());
  const sessions = (await (
    await browser.get("/api/auth/list-sessions")
  ).json()) as unknown[];
  expect(sessions).toHaveLength(2);

  const revoked = await browser.post("/api/auth/revoke-session", {
    token: current.session.token,
  });
  expect(revoked.status).toBe(200);
  expect(await (await phone.get("/api/auth/get-session")).json()).toBeNull();
});

test("keeps the last passkey", async () => {
  const { browser } = await install(createServer());
  const id = testDb.db.select().from(passkey).get()?.id;
  const response = await browser.post("/api/auth/passkey/delete-passkey", {
    id,
  });
  expect(response.status).toBe(409);
  expect(testDb.db.select().from(passkey).all()).toHaveLength(1);

  const second = createSoftwareAuthenticator(origin);
  expect((await registerPasskey(browser, second, "")).status).toBe(200);
  const allowed = await browser.post("/api/auth/passkey/delete-passkey", {
    id,
  });
  expect(allowed.status).toBe(200);
  expect(testDb.db.select().from(passkey).all()).toHaveLength(1);
});
