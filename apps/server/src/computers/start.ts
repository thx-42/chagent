import type { Hono } from "hono";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { loadOrCreateKeyFile } from "../key-file.ts";
import { createSpawnerLink } from "./link.ts";
import { createComputers } from "./service.ts";
import { mountSpawner } from "./spawner-route.ts";

const sweepEveryMs = 60_000;

/**
 * Computers, when a spawner is configured: the shared token, the link, the
 * service, its idle sweep and the spawner's route.
 */
export async function startComputers(input: {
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
  let inject: ReturnType<typeof mountSpawner> | undefined;
  return {
    computers,
    mount(app: Hono): void {
      inject = mountSpawner(app, { token, link });
    },
    /** Attaches WebSockets to the Node server, once it exists. */
    inject: (server: Parameters<ReturnType<typeof mountSpawner>>[0]) =>
      inject?.(server),
  };
}
