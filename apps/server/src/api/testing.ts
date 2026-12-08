import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import pino from "pino";
import { createApp } from "../app.ts";
import { type Auth, createAuth } from "../auth/auth.ts";
import { createSetup } from "../auth/setup.ts";
import { issueToken } from "../auth/setup-token.ts";
import {
  createBrowser,
  registerPasskey,
} from "../auth/testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "../auth/testing/software-authenticator.ts";
import type { ComputerAccess } from "../computers/access.ts";
import { mountSpawner } from "../computers/spawner-route.ts";
import type { Database } from "../db/database.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createDevicePairing } from "../machines/device-pairing.ts";
import {
  createMachineLinks,
  type MachineLinks,
} from "../machines/machine-links.ts";
import { createMcpAccess, type McpAccessDeps } from "../mcp/agent-access.ts";
import type { Preview } from "../preview/preview.ts";
import { createWorkflowService } from "../proactive/workflows.ts";
import type { GitAccess } from "../projects/git-access.ts";
import { createProjectAgents } from "../projects/project-agents.ts";
import type { ClaudeAccess } from "../providers/claude/access.ts";
import { createCodexPool } from "../providers/codex/pool.ts";
import { loadVapid } from "../push/vapid.ts";
import type { ModelFactory, ModelTimeout } from "../runs/model.ts";
import { createRunService } from "../runs/service.ts";
import { scriptedModel } from "../runs/testing.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import { createVault } from "../vault/vault.ts";
import type { MachineInstallDeps } from "./machines.ts";

export const testOrigin = "https://chagent.example.test";

function testMcp(deps: Omit<McpAccessDeps, "logger" | "origin">) {
  const logger = pino({ level: "silent" });
  return createMcpAccess({ ...deps, logger, origin: testOrigin });
}

/** The first account, signed in with a passkey. */
async function signIn(app: ReturnType<typeof createApp>, token: string) {
  // Each server gets its own address: Better Auth counts tries per address,
  // in memory shared by every server of a test file.
  const ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join(".")}`;
  const browser = createBrowser(app, testOrigin, { "x-forwarded-for": ip });
  const started = await browser.post("/api/setup", {
    token,
    handle: "teo",
    displayName: "Teo",
  });
  const { context } = (await started.json()) as { context: string };
  const authenticator = createSoftwareAuthenticator(testOrigin);
  const registered = await registerPasskey(browser, authenticator, context);
  if (!registered.ok) {
    throw new Error(`Passkey registration failed: ${registered.status}`);
  }
  return browser;
}

/** The runs and the workflows of a test server, on the same model. */
function services(deps: Parameters<typeof createRunService>[0]) {
  const runs = createRunService({
    ...deps,
    onRunEnded: (agentMemberId) => deps.projects?.turnEnded(agentMemberId),
  });
  const workflows = createWorkflowService({
    ...deps,
    runs,
    logger: pino({ level: "silent" }),
  });
  return { runs, workflows };
}

function testCodex(dataDir: string, command: string[] | undefined) {
  return command
    ? createCodexPool({ dataDir, logger: pino({ level: "silent" }), command })
    : undefined;
}

/** Ends what a test server started, then removes its temporary files. */
async function cleanupServer(
  database: Awaited<ReturnType<typeof createTestDatabase>>,
  dataDir: string,
  runs: ReturnType<typeof createRunService>,
  mcp: ReturnType<typeof createMcpAccess>,
  codex: ReturnType<typeof createCodexPool> | undefined,
): Promise<void> {
  try {
    await runs.idle();
    await mcp.close();
    await codex?.stopAll();
    await database.cleanup();
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
}

/** Machine links and the codes a computer exchanges for one (D-174). */
function testPairing(db: Database) {
  const links = createMachineLinks({
    db,
    localToken: randomBytes(32).toString("base64"),
    logger: pino({ level: "silent" }),
  });
  return { links, pairing: createDevicePairing({ db, links }) };
}

/** The API's pairing route and the spawner's, when a computer pairs by code. */
function pairingMount(
  mount: AppOptions["mount"],
  devicePairing: ReturnType<typeof testPairing> | undefined,
  auth: Auth,
  db: Database,
) {
  if (!mount && !devicePairing) return undefined;
  return (target: Hono) => {
    mount?.(target, { auth, db });
    if (devicePairing) {
      mountSpawner(target, {
        links: devicePairing.links,
        pairing: devicePairing.pairing,
      });
    }
  };
}

/** Git access and agents' work in projects, when machines are linked. */
function projectsOf(
  db: Database,
  vault: ReturnType<typeof createVault>,
  links: AppOptions["links"],
  gitAccess: AppOptions["gitAccess"],
) {
  const git = gitAccess?.({ db, vault });
  const projectAgents =
    links && createProjectAgents({ db, links, gitAccess: git });
  return { git, projectAgents };
}

/** The first-run setup and the authentication of a test server. */
function testAuth(db: Database) {
  const setup = createSetup(db);
  const auth = createAuth({
    db,
    origin: testOrigin,
    secret: randomBytes(32).toString("base64"),
    registration: setup.gate,
  });
  return { setup, auth };
}

type AppOptions = {
  modelFactory?: ModelFactory;
  modelTimeout?: ModelTimeout;
  computers?: ComputerAccess;
  /** Stands in for every machine's spawner, for a project's power. */
  links?: Pick<MachineLinks, "of">;
  /** A computer pairs itself by code: the API's route and the spawner's (D-174). */
  pairDevice?: boolean;
  /** Projects' previews (D-170). */
  preview?: Preview;
  /** Installing chagent-node on an SSH machine; mutable, filled after startup. */
  machineInstall?: MachineInstallDeps;
  claude?: ClaudeAccess;
  /** A stand-in for `codex app-server`, to run ChatGPT agents offline. */
  codexCommand?: string[];
  /** Where local MCP servers start, standing in for the spawner. */
  mcpComputers?: McpAccessDeps["computers"];
  /** Answers Google's token endpoint. */
  googleFetch?: typeof fetch;
  /** Git credentials asked by containers, built on the server's database and vault. */
  gitAccess?: (deps: {
    db: Database;
    vault: ReturnType<typeof createVault>;
  }) => GitAccess;
  /** Where the server logs, to read what it wrote. */
  logger?: pino.Logger;
  /** Routes outside the session check, such as a WebSocket. */
  mount?: (app: Hono, deps: { auth: Auth; db: Database }) => void;
};

/** A real server on a temporary database, with the first account signed in. */
export async function createSignedInApp({
  modelFactory = () => scriptedModel(["Bonjour !"]),
  modelTimeout,
  computers,
  links,
  pairDevice,
  preview,
  machineInstall,
  claude,
  codexCommand,
  mcpComputers,
  googleFetch,
  gitAccess,
  logger,
  mount,
}: AppOptions = {}) {
  const database = await createTestDatabase();
  const dataDir = await mkdtemp(join(tmpdir(), "chagent-data-"));
  const { db } = database;
  const { setup, auth } = testAuth(db);
  const devicePairing = pairDevice ? testPairing(db) : undefined;
  const mountAll = pairingMount(mount, devicePairing, auth, db);
  const registry = createSecretRegistry();
  const vault = createVault({ db, key: randomBytes(32), registry });
  const codex = testCodex(dataDir, codexCommand);
  const mcp = testMcp({ db, vault, registry, computers: mcpComputers });
  const { git, projectAgents } = projectsOf(db, vault, links, gitAccess);
  const { runs, workflows } = services({
    db,
    vault,
    mcp,
    registry,
    modelFactory,
    modelTimeout,
    computers,
    projects: projectAgents,
    codex,
    dataDir,
  });
  const app = createApp({
    auth,
    ...(logger && { logger }),
    ...(mountAll && { mount: mountAll }),
    setup,
    trustProxy: { kind: "x-forwarded-for", hops: 1 },
    api: {
      auth,
      db,
      origin: testOrigin,
      dataDir,
      vault,
      runs,
      workflows,
      mcp,
      links,
      gitAccess: git,
      projectAgents,
      machineInstall,
      pairing: devicePairing?.pairing,
      claude,
      codex,
      vapid: await loadVapid(dataDir, testOrigin),
      modelFactory,
      artifactKey: randomBytes(32),
      googleFetch,
      preview,
    },
  });
  const browser = await signIn(app, issueToken(db, "setup"));
  return {
    app,
    db,
    browser,
    dataDir,
    vault,
    runs,
    workflows,
    projectAgents,
    cleanup: () => cleanupServer(database, dataDir, runs, mcp, codex),
  };
}
