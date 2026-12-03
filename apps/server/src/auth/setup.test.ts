import { randomBytes } from "node:crypto";
import { registrationContextSchema } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { newId } from "../db/id.ts";
import { handle, passkey, setupToken, user } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createAuth } from "./auth.ts";
import { createRegistrant } from "./registration.ts";
import { createSetup } from "./setup.ts";
import { issueToken } from "./setup-token.ts";
import {
  type Browser,
  createBrowser,
  registerPasskey,
  signInWithPasskey,
} from "./testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "./testing/software-authenticator.ts";

const origin = "https://chagent.example.test";
const account = { handle: "teo", displayName: "Teo" };
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  testDb = await createTestDatabase();
  const setup = createSetup(testDb.db);
  const auth = createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
    registration: setup.gate,
  });
  app = createApp({ auth, setup });
});

afterEach(async () => {
  await testDb.cleanup();
});

async function contextFrom(response: Response): Promise<string> {
  expect(response.status).toBe(200);
  return registrationContextSchema.parse(await response.json()).context;
}

async function install(browser: Browser) {
  const token = issueToken(testDb.db, "setup");
  const context = await contextFrom(
    await browser.post("/api/setup", { token, ...account }),
  );
  const authenticator = createSoftwareAuthenticator(origin);
  const response = await registerPasskey(browser, authenticator, context);
  expect(response.status).toBe(200);
  return { token, context, authenticator };
}

test("installs the first account once, then closes registration", async () => {
  const browser = createBrowser(app, origin);
  expect(await (await browser.get("/api/setup")).json()).toEqual({
    installed: false,
  });
  const { token, context, authenticator } = await install(browser);

  expect(await (await browser.get("/api/setup")).json()).toEqual({
    installed: true,
  });
  expect(testDb.db.select().from(user).all()).toMatchObject([
    { handle: "teo", name: "Teo" },
  ]);
  const again = await browser.post("/api/setup", {
    token,
    handle: "intrus",
    displayName: "Intrus",
  });
  expect(again.status).toBe(403);
  const stranger = createBrowser(app, origin);
  const reused = await registerPasskey(stranger, authenticator, context);
  expect(reused.status).toBe(403);
});

test.each(["unknown", "expired", "recovery"])(
  "refuses an installation with an %s token",
  async (kind) => {
    let token = "not-a-token";
    if (kind === "recovery") token = issueToken(testDb.db, "recovery");
    if (kind === "expired") {
      token = issueToken(testDb.db, "setup");
      testDb.db
        .update(setupToken)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .run();
    }
    const response = await createBrowser(app, origin).post("/api/setup", {
      token,
      ...account,
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "INVALID_TOKEN" });
  },
);

test("rejects an invalid handle", async () => {
  const response = await createBrowser(app, origin).post("/api/setup", {
    token: issueToken(testDb.db, "setup"),
    handle: "Teo !",
    displayName: "Teo",
  });
  expect(response.status).toBe(400);
});

test("replaces an account left without a passkey", async () => {
  createRegistrant(testDb.db, { userId: newId(), ...account });
  await install(createBrowser(app, origin));
  expect(testDb.db.select().from(user).all()).toHaveLength(1);
  expect(testDb.db.select().from(handle).all()).toHaveLength(1);
  expect(testDb.db.select().from(passkey).all()).toHaveLength(1);
});

test("recovers the account with a single-use link", async () => {
  await install(createBrowser(app, origin));
  const token = issueToken(testDb.db, "recovery");
  const first = createBrowser(app, origin);
  const second = createBrowser(app, origin);
  const context = await contextFrom(
    await first.post("/api/recovery", { token }),
  );
  const rival = await contextFrom(
    await second.post("/api/recovery", { token }),
  );

  const replacement = createSoftwareAuthenticator(origin);
  expect((await registerPasskey(first, replacement, context)).status).toBe(200);
  const late = createSoftwareAuthenticator(origin);
  expect((await registerPasskey(second, late, rival)).status).toBe(403);

  expect(testDb.db.select().from(user).all()).toHaveLength(1);
  expect(testDb.db.select().from(passkey).all()).toHaveLength(2);
  expect(await (await first.get("/api/auth/get-session")).json()).toMatchObject(
    { user: { handle: "teo" } },
  );
  const later = createBrowser(app, origin);
  expect((await signInWithPasskey(later, replacement)).status).toBe(200);
  expect((await later.post("/api/recovery", { token })).status).toBe(403);
});
