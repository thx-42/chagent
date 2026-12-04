import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { createAuth } from "../auth/auth.ts";
import { createSetup } from "../auth/setup.ts";
import { createTestDatabase } from "../db/testing.ts";
import { webRoutes } from "./web.ts";

let root: string;
let webDir: string;
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "chagent-web-"));
  webDir = join(root, "dist");
  await mkdir(join(webDir, "assets"), { recursive: true });
  await writeFile(join(webDir, "index.html"), "<h1>chagent</h1>");
  await writeFile(join(webDir, "assets", "app.js"), "console.log('app')");
  await writeFile(join(root, "secret.txt"), "secret");
  testDb = await createTestDatabase();
  const setup = createSetup(testDb.db);
  const auth = createAuth({
    db: testDb.db,
    origin: "http://localhost:8787",
    secret: randomBytes(32).toString("base64"),
    registration: setup.gate,
  });
  app = createApp({ auth, setup, webDir });
});

afterEach(async () => {
  await testDb.cleanup();
  await rm(root, { recursive: true, force: true });
});

test("serves the index with security headers and no cache", async () => {
  const response = await app.request("/");
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("chagent");
  expect(response.headers.get("cache-control")).toBe("no-cache");
  expect(response.headers.get("content-security-policy")).toContain(
    "default-src",
  );
});

test("falls back to the index for front routes", async () => {
  const response = await app.request("/connexion");
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("chagent");
});

test("serves assets with an immutable cache", async () => {
  const response = await app.request("/assets/app.js");
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("console.log");
  expect(response.headers.get("cache-control")).toBe(
    "public, max-age=31536000, immutable",
  );
});

test("keeps JSON 404 for unknown API routes", async () => {
  const response = await app.request("/api/inconnu");
  expect(response.status).toBe(404);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toEqual({
    code: "NOT_FOUND",
    message: "Route inconnue.",
  });
});

test("does not serve files outside the web directory", async () => {
  const responses = await Promise.all([
    app.request("/%2e%2e/secret.txt"),
    app.request("/assets/%2e%2e/%2e%2e/secret.txt"),
  ]);
  for (const response of responses) {
    expect(await response.text()).not.toContain("secret");
  }
});

test("webRoutes alone skips API paths", async () => {
  const response = await webRoutes(webDir).request("/api/inconnu");
  expect(response.status).toBe(404);
});
