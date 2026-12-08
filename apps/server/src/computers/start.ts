import type { GitCredentialAsk } from "@chagent/shared";
import type { Hono } from "hono";
import type { Logger } from "pino";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import { loadOrCreateKeyFile } from "../key-file.ts";
import { localMachineId } from "../machines/local-machine.ts";
import { createMachineLinks } from "../machines/machine-links.ts";
import { mountBrowserScreen } from "./browser-screen-route.ts";
import { createProcessRelay } from "./process-relay.ts";
import { createScreenRelay } from "./screen-relay.ts";
import { mountScreen } from "./screen-route.ts";
import { createComputers } from "./service.ts";
import { mountSpawner } from "./spawner-route.ts";
import { mountTerminal } from "./terminal-route.ts";

const sweepEveryMs = 15_000;

/**
 * Computers, when a spawner is configured: each machine's link, the service,
 * its idle sweep and the spawner's route. Agents' computers stay local.
 */
export async function startComputers(input: {
  auth: Auth;
  db: Database;
  tokenFile: string;
  notify(workspaceId: string): void;
  logger: Logger;
  onGitAsk?(machineId: string, ask: GitCredentialAsk): void;
}) {
  // The spawner sends the file's text as is: base64, like the file.
  const token = (await loadOrCreateKeyFile(input.tokenFile)).toString("base64");
  const links = createMachineLinks({
    db: input.db,
    localToken: token,
    logger: input.logger,
    onGitAsk: (machineId, ask) => input.onGitAsk?.(machineId, ask),
    onStates: (machineId, states) => {
      if (machineId === localMachineId) computers.onStates(states);
    },
  });
  const computers = createComputers({
    ...input,
    link: links.of(localMachineId),
  });
  setInterval(() => void computers.sweep(), sweepEveryMs).unref();
  const relay = createScreenRelay();
  const processes = createProcessRelay();
  let inject: ReturnType<typeof mountSpawner>["injectWebSocket"] | undefined;
  return {
    computers,
    /** Processes run in computers (MCP servers), reached through the spawner. */
    processes,
    links,
    mount(app: Hono): void {
      const sockets = mountSpawner(app, { links, relay, processes });
      mountScreen(app, sockets.upgradeWebSocket, {
        auth: input.auth,
        db: input.db,
        link: links.of(localMachineId),
        relay,
        computers,
        logger: input.logger,
      });
      mountBrowserScreen(app, sockets.upgradeWebSocket, {
        auth: input.auth,
        db: input.db,
        links,
        relay,
        logger: input.logger,
      });
      mountTerminal(app, sockets.upgradeWebSocket, {
        auth: input.auth,
        db: input.db,
        links,
        processes,
        logger: input.logger,
      });
      inject = sockets.injectWebSocket;
    },
    /** Attaches WebSockets to the Node server, once it exists. */
    inject: (
      server: Parameters<ReturnType<typeof mountSpawner>["injectWebSocket"]>[0],
    ) => inject?.(server),
  };
}
