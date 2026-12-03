import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import * as authSchema from "../db/auth-schema.ts";
import { handle } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createAuth } from "./auth.ts";
import { createRegistrant, type RegistrationGate } from "./registration.ts";
import { createSetup } from "./setup.ts";
import {
  createBrowser,
  registerPasskey,
  signInWithPasskey,
} from "./testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "./testing/software-authenticator.ts";

const origin = "https://chagent.example.test:8787";
const sessionPath = "/api/auth/get-session";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  testDb = await createTestDatabase();
});

afterEach(async () => {
  await testDb.cleanup();
});

function authWith(registration: RegistrationGate) {
  return createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
    registration,
  });
}

function createGate() {
  const userId = randomBytes(8).toString("hex");
  let completions = 0;
  const registrant = { userId, handle: "minou", displayName: "Minou" };
  const gate: RegistrationGate = {
    async resolve() {
      return registrant;
    },
    commit() {
      completions += 1;
      createRegistrant(testDb.db, registrant);
    },
  };
  return { gate, userId, completed: () => completions };
}

async function bootstrap() {
  const { gate, userId, completed } = createGate();
  const server = createApp({
    auth: authWith(gate),
    setup: createSetup(testDb.db),
  });
  const authenticator = createSoftwareAuthenticator(origin);
  const browser = createBrowser(server, origin);
  const response = await registerPasskey(browser, authenticator, "setup");
  expect(response.status).toBe(200);
  return { server, authenticator, browser, userId, completed };
}

test("registers a user, handle and passkey, then opens a session", async () => {
  const { browser, userId, completed } = await bootstrap();
  const { db } = testDb;
  expect(db.select().from(authSchema.user).all()).toHaveLength(1);
  expect(db.select().from(authSchema.passkey).all()).toHaveLength(1);
  expect(db.select().from(handle).all()).toMatchObject([
    { handle: "minou", userId },
  ]);
  expect(completed()).toBe(1);

  const sessionResponse = await browser.get(sessionPath);
  expect(await sessionResponse.json()).toMatchObject({
    user: { id: userId, handle: "minou", name: "Minou" },
  });
});

test("signs in with the passkey alone and starts a new session", async () => {
  const { server, authenticator, userId } = await bootstrap();
  const other = createBrowser(server, origin);
  const response = await signInWithPasskey(other, authenticator);
  expect(response.status).toBe(200);

  const sessionResponse = await other.get(sessionPath);
  expect(await sessionResponse.json()).toMatchObject({ user: { id: userId } });
  expect(testDb.db.select().from(authSchema.session).all()).toHaveLength(2);
});

test("adds a second passkey to a signed-in user without a new session", async () => {
  const { authenticator, browser } = await bootstrap();
  const sessionsBefore = testDb.db
    .select()
    .from(authSchema.session)
    .all().length;

  const response = await registerPasskey(browser, authenticator, "setup");
  expect(response.status).toBe(200);

  const { db } = testDb;
  expect(db.select().from(authSchema.passkey).all()).toHaveLength(2);
  expect(db.select().from(authSchema.user).all()).toHaveLength(1);
  expect(db.select().from(authSchema.session).all()).toHaveLength(
    sessionsBefore,
  );
});

test("refuses a registration response signed for another origin", async () => {
  const { gate, completed } = createGate();
  const server = createApp({
    auth: authWith(gate),
    setup: createSetup(testDb.db),
  });
  const browser = createBrowser(server, origin);
  const evil = createSoftwareAuthenticator("https://evil.example");
  const response = await registerPasskey(browser, evil, "setup");

  expect(response.status).toBe(400);
  const { db } = testDb;
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
  expect(db.select().from(authSchema.passkey).all()).toHaveLength(0);
  expect(completed()).toBe(0);
});
