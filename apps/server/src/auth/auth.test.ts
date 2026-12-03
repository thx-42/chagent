import { randomBytes } from "node:crypto";
import { getAuthTables } from "better-auth/db";
import { getTableColumns, getTableName } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import * as authSchema from "../db/auth-schema.ts";
import { newId } from "../db/id.ts";
import { handle } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { AppError } from "../errors.ts";
import { createAuth } from "./auth.ts";
import {
  closedRegistration,
  createRegistrant,
  type RegistrationGate,
} from "./registration.ts";

const origin = "https://chagent.example.test:8787";
const registerOptions = "/api/auth/passkey/generate-register-options";
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  testDb = await createTestDatabase();
});

afterEach(async () => {
  await testDb.cleanup();
});

function authWith(registration: RegistrationGate = closedRegistration) {
  return createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
    registration,
  });
}

test("returns a null session without a cookie", async () => {
  const response = await createApp({ auth: authWith() }).request(
    "/api/auth/get-session",
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toBeNull();
});

test("rejects closed registration without creating a user", async () => {
  const { db } = testDb;
  const response = await createApp({ auth: authWith() }).request(
    registerOptions,
  );
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "REGISTRATION_CLOSED" });
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
});

test("returns registration options for the configured RP without a session", async () => {
  const registration: RegistrationGate = {
    async resolve(context) {
      expect(context).toBe("setup");
      return { userId: newId(), handle: "minou", displayName: "Minou" };
    },
    complete: closedRegistration.complete,
  };
  const response = await createApp({ auth: authWith(registration) }).request(
    `${registerOptions}?context=setup`,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    rp: { id: "chagent.example.test", name: "chagent" },
    user: { name: "minou", displayName: "Minou" },
  });
  expect(testDb.db.select().from(authSchema.user).all()).toHaveLength(0);
});

test.each(["sign-up", "sign-in"])(
  "exposes no email/password %s route",
  async (action) => {
    const response = await createApp({ auth: authWith() }).request(
      `/api/auth/${action}/email`,
      {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({
          email: "minou@example.test",
          password: "example-password",
          name: "Minou",
        }),
      },
    );
    expect(response.status).toBe(404);
  },
);

test("leaves profile updates to the chagent API", async () => {
  const response = await createApp({ auth: authWith() }).request(
    "/api/auth/update-user",
    {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ image: "../../vault.key" }),
    },
  );
  expect(response.status).toBe(404);
});

test("defines all columns expected by Better Auth", () => {
  const tables = Object.values(authSchema);
  for (const { modelName, fields } of Object.values(
    getAuthTables(authWith().options),
  )) {
    const table = tables.find(
      (candidate) => getTableName(candidate) === modelName,
    );
    expect(table, modelName).toBeDefined();
    if (!table) throw new Error(modelName);
    const columns = getTableColumns(table);
    for (const [field, { fieldName }] of Object.entries(fields)) {
      expect(columns, `${modelName}.${field}`).toHaveProperty(
        fieldName ?? field,
      );
    }
    expect(columns).toHaveProperty("id");
  }
  expect(authSchema.user.name.name).toBe("display_name");
  expect(authSchema.user.image.name).toBe("avatar_path");
});

test("rejects a handle already reserved by an agent", () => {
  const { db } = testDb;
  db.insert(handle).values({ handle: "minou", agentId: newId() }).run();
  const registrant = { userId: newId(), handle: "minou", displayName: "Minou" };
  expect(() =>
    createRegistrant(db, closedRegistration, null, registrant),
  ).toThrow(expect.objectContaining({ code: "HANDLE_TAKEN" }));
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
});

test("rolls back the user and handle if the gate cannot complete", () => {
  const { db } = testDb;
  const registrant = { userId: newId(), handle: "minou", displayName: "Minou" };
  const error = new AppError(
    "REGISTRATION_EXPIRED",
    "Recommencez l’inscription.",
  );
  const registration: RegistrationGate = {
    async resolve() {
      return registrant;
    },
    complete(context, resolved) {
      expect(context).toBe("setup");
      expect(resolved).toEqual(registrant);
      expect(db.select().from(authSchema.user).get()).toMatchObject({
        email: `${registrant.userId}@users.chagent.invalid`,
      });
      expect(db.select().from(handle).get()).toMatchObject({
        userId: registrant.userId,
      });
      throw error;
    },
  };
  expect(() => createRegistrant(db, registration, "setup", registrant)).toThrow(
    error,
  );
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
  expect(db.select().from(handle).all()).toHaveLength(0);
});
