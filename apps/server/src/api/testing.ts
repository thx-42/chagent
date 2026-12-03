import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../app.ts";
import { createAuth } from "../auth/auth.ts";
import { createSetup } from "../auth/setup.ts";
import { issueToken } from "../auth/setup-token.ts";
import {
  createBrowser,
  registerPasskey,
} from "../auth/testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "../auth/testing/software-authenticator.ts";
import { createTestDatabase } from "../db/testing.ts";
import { AppError } from "../errors.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import { createVault } from "../vault/vault.ts";

export const testOrigin = "https://chagent.example.test";

/** A real server on a temporary database, with the first account signed in. */
export async function createSignedInApp() {
  const database = await createTestDatabase();
  const dataDir = await mkdtemp(join(tmpdir(), "chagent-data-"));
  const { db } = database;
  const setup = createSetup(db);
  const auth = createAuth({
    db,
    origin: testOrigin,
    secret: randomBytes(32).toString("base64"),
    registration: setup.gate,
  });
  const vault = createVault({
    db,
    key: randomBytes(32),
    registry: createSecretRegistry(),
  });
  const app = createApp({
    auth,
    setup,
    api: { auth, db, origin: testOrigin, dataDir, vault },
  });
  const browser = createBrowser(app, testOrigin);
  const started = await browser.post("/api/setup", {
    token: issueToken(db, "setup"),
    handle: "teo",
    displayName: "Teo",
  });
  const { context } = (await started.json()) as { context: string };
  const authenticator = createSoftwareAuthenticator(testOrigin);
  const registered = await registerPasskey(browser, authenticator, context);
  if (!registered.ok) {
    throw new AppError("TEST_SETUP", `Inscription : ${registered.status}`);
  }
  return {
    app,
    db,
    browser,
    dataDir,
    vault,
    async cleanup() {
      try {
        await database.cleanup();
      } finally {
        await rm(dataDir, { recursive: true, force: true });
      }
    },
  };
}
