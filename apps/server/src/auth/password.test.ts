import { randomBytes } from "node:crypto";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { registrationContextSchema } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createAuth } from "./auth.ts";
import { createSetup } from "./setup.ts";
import { issueToken } from "./setup-token.ts";
import {
  type Browser,
  createBrowser,
  registerPasskey,
} from "./testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "./testing/software-authenticator.ts";

const origin = "https://chagent.example.test";
const password = "correct horse battery";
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

const browser = () => createBrowser(app, origin);

async function contextFor(b: Browser, path: string, body: object) {
  const response = await b.post(path, body);
  expect(response.status).toBe(200);
  return registrationContextSchema.parse(await response.json()).context;
}

async function signedInHandle(b: Browser): Promise<string | undefined> {
  const body = z
    .object({ user: z.object({ handle: z.string() }) })
    .nullable()
    .parse(await (await b.get("/api/auth/get-session")).json());
  return body?.user.handle;
}

async function installWithPassword(): Promise<Browser> {
  const b = browser();
  const token = issueToken(testDb.db, "setup");
  const context = await contextFor(b, "/api/setup", {
    token,
    handle: "teo",
    displayName: "Teo",
  });
  const response = await b.post("/api/setup/password", { context, password });
  expect(response.status).toBe(200);
  return b;
}

async function enableTotp(b: Browser): Promise<() => Promise<string>> {
  const enabled = await b.post("/api/auth/two-factor/enable", { password });
  const { totpURI } = z
    .object({ totpURI: z.string() })
    .parse(await enabled.json());
  const secret = new URL(totpURI).searchParams.get("secret") ?? "";
  const otp = createOTP(base32.decode(secret));
  const verified = await b.post("/api/auth/two-factor/verify-totp", {
    code: await otp.totp(),
  });
  expect(verified.status).toBe(200);
  return otp.totp;
}

test("installs with a password, then signs in by handle", async () => {
  const owner = await installWithPassword();
  expect(await signedInHandle(owner)).toBe("teo");
  expect(await (await owner.get("/api/setup")).json()).toEqual({
    installed: true,
  });

  const other = browser();
  const wrong = await other.post("/api/sign-in/password", {
    handle: "teo",
    password: "not the password",
  });
  expect(wrong.status).toBe(401);
  const unknown = await other.post("/api/sign-in/password", {
    handle: "personne",
    password,
  });
  expect(unknown.status).toBe(401);
  await other.post("/api/sign-in/password", { handle: "Teo", password });
  expect(await signedInHandle(other)).toBe("teo");
});

test("asks for the TOTP code after the password", async () => {
  const code = await enableTotp(await installWithPassword());

  const other = browser();
  const first = await other.post("/api/sign-in/password", {
    handle: "teo",
    password,
  });
  expect(await first.json()).toMatchObject({ twoFactorRedirect: true });
  expect(await signedInHandle(other)).toBeUndefined();
  const badCode = await other.post("/api/auth/two-factor/verify-totp", {
    code: "000000",
  });
  expect(badCode.status).toBe(401);
  await other.post("/api/auth/two-factor/verify-totp", { code: await code() });
  expect(await signedInHandle(other)).toBe("teo");
});

test("recovery sets a new password and turns the second factor off", async () => {
  const owner = await installWithPassword();
  await enableTotp(owner);

  const rescuer = browser();
  const context = await contextFor(rescuer, "/api/recovery", {
    token: issueToken(testDb.db, "recovery"),
  });
  const newPassword = "a brand new password";
  await rescuer.post("/api/setup/password", { context, password: newPassword });
  expect(await signedInHandle(rescuer)).toBe("teo");
  expect(await signedInHandle(owner)).toBeUndefined();

  const later = browser();
  await later.post("/api/sign-in/password", {
    handle: "teo",
    password: newPassword,
  });
  expect(await signedInHandle(later)).toBe("teo");
  const reused = await rescuer.post("/api/setup/password", {
    context,
    password,
  });
  expect(reused.status).toBe(403);
});

test("a passkey account adds a password, then may drop its passkey", async () => {
  const owner = browser();
  const context = await contextFor(owner, "/api/setup", {
    token: issueToken(testDb.db, "setup"),
    handle: "teo",
    displayName: "Teo",
  });
  const authenticator = createSoftwareAuthenticator(origin);
  await registerPasskey(owner, authenticator, context);
  const passkeys = z
    .array(z.object({ id: z.string() }))
    .parse(
      await (await owner.get("/api/auth/passkey/list-user-passkeys")).json(),
    );
  const id = passkeys[0]?.id;
  const refused = await owner.post("/api/auth/passkey/delete-passkey", { id });
  expect(refused.status).toBe(409);

  const added = await owner.post("/api/account/password", { password });
  expect(added.status).toBe(200);
  const again = await owner.post("/api/account/password", { password });
  expect(again.status).toBe(400);
  const removed = await owner.post("/api/auth/passkey/delete-passkey", { id });
  expect(removed.status).toBe(200);

  const other = browser();
  await other.post("/api/sign-in/password", { handle: "teo", password });
  expect(await signedInHandle(other)).toBe("teo");
});
