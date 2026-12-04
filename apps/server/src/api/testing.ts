import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pino from "pino";
import { createApp } from "../app.ts";
import { createAuth } from "../auth/auth.ts";
import { createSetup } from "../auth/setup.ts";
import { issueToken } from "../auth/setup-token.ts";
import {
  createBrowser,
  registerPasskey,
} from "../auth/testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "../auth/testing/software-authenticator.ts";
import type { ComputerAccess } from "../computers/access.ts";
import { createTestDatabase } from "../db/testing.ts";
import { AppError } from "../errors.ts";
import type { ClaudeAccess } from "../providers/claude/access.ts";
import { createCodexPool } from "../providers/codex/pool.ts";
import type { ModelFactory } from "../runs/model.ts";
import { createRunService } from "../runs/service.ts";
import { scriptedModel } from "../runs/testing.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import { createVault } from "../vault/vault.ts";

export const testOrigin = "https://chagent.example.test";

/** A real server on a temporary database, with the first account signed in. */
export async function createSignedInApp({
  modelFactory = () => scriptedModel(["Bonjour !"]),
  computers,
  claude,
  codexCommand,
}: {
  modelFactory?: ModelFactory;
  computers?: ComputerAccess;
  claude?: ClaudeAccess;
  /** A stand-in for `codex app-server`, to run ChatGPT agents offline. */
  codexCommand?: string[];
} = {}) {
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
  const registry = createSecretRegistry();
  const vault = createVault({ db, key: randomBytes(32), registry });
  const codex = codexCommand
    ? createCodexPool({
        dataDir,
        logger: pino({ level: "silent" }),
        command: codexCommand,
      })
    : undefined;
  const runs = createRunService({
    db,
    vault,
    registry,
    modelFactory,
    computers,
    codex,
    dataDir,
  });
  const app = createApp({
    auth,
    setup,
    api: { auth, db, origin: testOrigin, dataDir, vault, runs, claude, codex },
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
    runs,
    async cleanup() {
      try {
        await runs.idle();
        await codex?.stopAll();
        await database.cleanup();
      } finally {
        await rm(dataDir, { recursive: true, force: true });
      }
    },
  };
}
