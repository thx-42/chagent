import { randomBytes } from "node:crypto";
import { healthSchema } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createAuth } from "./auth/auth.ts";
import { createSetup } from "./auth/setup.ts";
import { createTestDatabase } from "./db/testing.ts";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  testDb = await createTestDatabase();
  const setup = createSetup(testDb.db);
  const auth = createAuth({
    db: testDb.db,
    origin: "http://localhost:8787",
    secret: randomBytes(32).toString("base64"),
    registration: setup.gate,
  });
  app = createApp({ auth, setup });
});

afterEach(async () => {
  await testDb.cleanup();
});

test("returns the shared health contract", async () => {
  const response = await app.request("/api/health");
  expect(response.status).toBe(200);
  expect(healthSchema.parse(await response.json())).toEqual({
    status: "ok",
    name: "chagent",
  });
});

test("returns 404 for an unknown route", async () => {
  const response = await app.request("/api/unknown");
  expect(response.status).toBe(404);
});
