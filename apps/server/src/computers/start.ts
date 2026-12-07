import type { Hono } from "hono";
import type { Logger } from "pino";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import { loadOrCreateKeyFile } from "../key-file.ts";
import { createSpawnerLink } from "./link.ts";
import { createProcessRelay } from "./process-relay.ts";
import { createScreenRelay } from "./screen-relay.ts";
import { mountScreen } from "./screen-route.ts";
import { createComputers } from "./service.ts";
import { mountSpawner } from "./spawner-route.ts";
import { mountTerminal } from "./terminal-route.ts";

const sweepEveryMs = 15_000;

/**
 * Computers, when a spawner is configured: the shared token, the link, the
 * service, its idle sweep and the spawner's route.
 */
export async function startComputers(input: {
  auth: Auth;
  db: Database;
  tokenFile: string;
  notify(workspaceId: string): void;
  logger: Logger;
}) {
  // The spawner sends the file's text as is: base64, like the file.
  const token = (await loadOrCreateKeyFile(input.tokenFile)).toString("base64");
  const link = createSpawnerLink({
    logger: input.logger,
    onStates: (states) => computers.onStates(states),
  });
  const computers = createComputers({ ...input, link });
  setInterval(() => void computers.sweep(), sweepEveryMs).unref();
  const relay = createScreenRelay();
  const processes = createProcessRelay();
  let inject: ReturnType<typeof mountSpawner>["injectWebSocket"] | undefined;
  return {
    computers,
    /** Processes run in computers (MCP servers), reached through the spawner. */
    processes,
    link,
    mount(app: Hono): void {
      const sockets = mountSpawner(app, { token, link, relay, processes });
      mountScreen(app, sockets.upgradeWebSocket, {
        auth: input.auth,
        db: input.db,
        link,
        relay,
        computers,
        logger: input.logger,
      });
      mountTerminal(app, sockets.upgradeWebSocket, {
        auth: input.auth,
        db: input.db,
        link,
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
