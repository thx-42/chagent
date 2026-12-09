import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { newId } from "../db/id.ts";
import { passkey, session, user } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createAuth } from "./auth.ts";
import { createRegistrant } from "./registration.ts";
import { createSetup } from "./setup.ts";
import { issueToken } from "./setup-token.ts";
import { installWithPassword, signInWithPassword } from "./testing/account.ts";
import {
  addPasskey,
  type Browser,
  createBrowser,
  signInWithPasskey,
} from "./testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "./testing/software-authenticator.ts";

const origin = "https://felis.example.test";
const sessionPath = "/api/auth/get-session";
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  testDb = await createTestDatabase();
  const auth = createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
  });
  // Each browser gets its own address: Better Auth counts tries per address,
  // in memory shared by the whole file.
  app = createApp({
    auth,
    setup: createSetup(testDb.db),
    trustProxy: { kind: "x-forwarded-for", hops: 1 },
  });
});

afterEach(async () => {
  await testDb.cleanup();
});

let nextAddress = 1;
const browser = () =>
  createBrowser(app, origin, {
    "x-forwarded-for": `198.51.100.${nextAddress++}`,
  });

async function signedInAs(b: Browser): Promise<string | undefined> {
  const body = (await (await b.get(sessionPath)).json()) as {
    user?: { handle: string };
  } | null;
  return body?.user?.handle;
}

async function accountWithPasskey() {
  const owner = browser();
  await installWithPassword(owner, issueToken(testDb.db, "setup"));
  const authenticator = createSoftwareAuthenticator(origin);
  expect((await addPasskey(owner, authenticator)).status).toBe(200);
  return { owner, authenticator };
}

test("a new passkey turns the second step on, and only for the password sign-in", async () => {
  await accountWithPasskey();
  expect(testDb.db.select().from(user).get()?.twoFactorEnabled).toBe(true);

  const other = browser();
  const first = await signInWithPassword(other);
  expect(await first.json()).toMatchObject({
    twoFactorRedirect: true,
    twoFactorMethods: ["passkey"],
  });
  expect(await signedInAs(other)).toBeUndefined();
});

test("the passkey finishes a sign-in that the password started", async () => {
  const { authenticator } = await accountWithPasskey();
  const other = browser();
  await signInWithPassword(other);
  expect((await signInWithPasskey(other, authenticator)).status).toBe(200);
  expect(await signedInAs(other)).toBe("teo");
  const again = await signInWithPasskey(other, authenticator);
  expect(again.status).toBe(401);
});

test("a passkey alone never signs in", async () => {
  const { authenticator } = await accountWithPasskey();
  const stranger = browser();
  const response = await signInWithPasskey(stranger, authenticator);
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ code: "PASSWORD_FIRST" });
  expect(await signedInAs(stranger)).toBeUndefined();
  expect(testDb.db.select().from(session).all()).toHaveLength(1);
});

test("refuses a passkey that belongs to another account", async () => {
  const { authenticator } = await accountWithPasskey();
  const { db } = testDb;
  const other = browser();
  await signInWithPassword(other);
  // The credential stays valid, but it is no longer this account's.
  const stranger = { userId: newId(), handle: "autre", displayName: "Autre" };
  createRegistrant(db, stranger);
  db.update(passkey).set({ userId: stranger.userId }).run();
  const response = await signInWithPasskey(other, authenticator);
  expect(response.status).toBe(401);
  expect(await signedInAs(other)).toBeUndefined();
});

test("removing the last passkey turns the second step off", async () => {
  const { owner } = await accountWithPasskey();
  const id = testDb.db.select().from(passkey).get()?.id;
  const removed = await owner.post("/api/auth/passkey/delete-passkey", { id });
  expect(removed.status).toBe(200);
  expect(testDb.db.select().from(user).get()?.twoFactorEnabled).toBe(false);
  const other = browser();
  await signInWithPassword(other);
  expect(await signedInAs(other)).toBe("teo");
});

test("a recovery removes the passkeys", async () => {
  await accountWithPasskey();
  const link = browser();
  const started = await link.post("/api/recovery", {
    token: issueToken(testDb.db, "recovery"),
  });
  const { context } = (await started.json()) as { context: string };
  const done = await link.post("/api/setup/password", {
    context,
    password: "another long password",
  });
  expect(done.status).toBe(200);
  expect(testDb.db.select().from(passkey).all()).toHaveLength(0);
  expect(testDb.db.select().from(user).get()?.twoFactorEnabled).toBe(false);
});
