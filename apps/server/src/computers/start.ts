import type { GitCredentialAsk } from "@chagent/shared";
import type { Hono } from "hono";
import type { Logger } from "pino";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import { loadOrCreateKeyFile } from "../key-file.ts";
import { createDevicePairing } from "../machines/device-pairing.ts";
import { localMachineId } from "../machines/local-machine.ts";
import { createMachineLinks } from "../machines/machine-links.ts";
import { createPreview } from "../preview/preview.ts";
import { previewDomainOf } from "../preview/preview-host.ts";
import { createProcessRelay } from "./process-relay.ts";
import { createScreenRelay } from "./screen-relay.ts";
import { mountScreen } from "./screen-route.ts";
import { createComputers } from "./service.ts";
import { mountSpawner } from "./spawner-route.ts";
import { mountTerminal } from "./terminal-route.ts";

const sweepEveryMs = 15_000;

/** Where computers download chagent-node, when the bundle is configured (D-174). */
function installOf(input: {
  nodeBundle?: string | undefined;
  preview: { origin: string };
}) {
  if (!input.nodeBundle) return {};
  return {
    install: { origin: input.preview.origin, bundlePath: input.nodeBundle },
  };
}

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
  /** The chagent-node bundle computers download to join (D-174). */
  nodeBundle?: string | undefined;
  /** chagent's origin and where projects' previews are served (D-170). */
  preview: {
    origin: string;
    domain?: string | undefined;
    port?: number | undefined;
  };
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
  const pairing = createDevicePairing({ db: input.db, links });
  const computers = createComputers({
    ...input,
    link: links.of(localMachineId),
  });
  setInterval(() => void computers.sweep(), sweepEveryMs).unref();
  const relay = createScreenRelay();
  const processes = createProcessRelay();
  const preview = createPreview({
    links,
    relay,
    logger: input.logger,
    origin: new URL(input.preview.origin),
    domain: previewDomainOf(input.preview.origin, input.preview.domain),
    port: input.preview.port,
  });
  let inject: ReturnType<typeof mountSpawner>["injectWebSocket"] | undefined;
  return {
    computers,
    /** Processes run in computers (MCP servers), reached through the spawner. */
    processes,
    links,
    /** Codes a computer exchanges for its machine token (D-174). */
    pairing,
    /** Projects' pages, each on its own origin. */
    preview,
    mount(app: Hono): void {
      const sockets = mountSpawner(app, {
        links,
        relay,
        processes,
        pairing,
        ...installOf(input),
      });
      mountScreen(app, sockets.upgradeWebSocket, {
        auth: input.auth,
        db: input.db,
        link: links.of(localMachineId),
        relay,
        computers,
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
    /** Attaches WebSockets, then the previews, to the Node server. */
    inject: (
      server: Parameters<ReturnType<typeof mountSpawner>["injectWebSocket"]>[0],
    ) => {
      inject?.(server);
      preview.attach(server);
    },
  };
}
