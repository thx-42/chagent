import { randomBytes } from "node:crypto";
import { getAuthTables } from "better-auth/db";
import { getTableColumns } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import * as authSchema from "../db/auth-schema.ts";
import { newId } from "../db/id.ts";
import { handle } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { AppError } from "../errors.ts";
import { createAuth } from "./auth.ts";
import { createRegistrant } from "./registration.ts";
import { createSetup } from "./setup.ts";

const origin = "https://felis.example.test:8787";
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  testDb = await createTestDatabase();
});

afterEach(async () => {
  await testDb.cleanup();
});

function authWith() {
  return createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
  });
}

function appWith() {
  return createApp({ auth: authWith(), setup: createSetup(testDb.db) });
}

test("returns a null session without a cookie", async () => {
  const response = await appWith().request("/api/auth/get-session");
  expect(response.status).toBe(200);
  expect(await response.json()).toBeNull();
});

test("offers no passkey registration without a session", async () => {
  const response = await appWith().request(
    "/api/auth/passkey/generate-register-options",
  );
  expect(response.status).toBe(401);
  expect(testDb.db.select().from(authSchema.user).all()).toHaveLength(0);
});

test.each(["sign-up", "sign-in"])(
  "exposes no email/password %s route",
  async (action) => {
    const response = await appWith().request(`/api/auth/${action}/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({
        email: "minou@example.test",
        password: "example-password",
        name: "Minou",
      }),
    });
    expect(response.status).toBe(404);
  },
);

test("leaves profile updates to the felis API", async () => {
  const response = await appWith().request("/api/auth/update-user", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ image: "../../vault.key" }),
  });
  expect(response.status).toBe(404);
});

test("defines all columns expected by Better Auth", () => {
  for (const { modelName, fields } of Object.values(
    getAuthTables(authWith().options),
  )) {
    // The Drizzle adapter finds a model by its export name.
    const table = Object.entries(authSchema).find(
      ([name]) => name === modelName,
    )?.[1];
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
  expect(() => createRegistrant(db, registrant)).toThrow(
    expect.objectContaining({ code: "HANDLE_TAKEN" }),
  );
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
});

test("rolls back the account if the preparation fails", () => {
  const { db } = testDb;
  const registrant = { userId: newId(), handle: "minou", displayName: "Minou" };
  const error = new AppError("INVALID_TOKEN", "api:errors.askNewLink");
  expect(() =>
    createRegistrant(db, registrant, () => {
      throw error;
    }),
  ).toThrow(error);
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
  expect(db.select().from(handle).all()).toHaveLength(0);
});
