import { Hono } from "hono";
import type { UpgradeWebSocket, WSContext } from "hono/ws";
import type { Logger } from "pino";
import { readAgentFile } from "../agents/agent-store.ts";
import { agentOf } from "../api/computer.ts";
import { requireUser, type SessionEnv } from "../api/session.ts";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { SpawnerLink } from "./link.ts";
import type { ScreenRelay } from "./screen-relay.ts";
import type { Computers } from "./service.ts";

/** Binary frames, as the WebSocket libraries hand them over. */
export function bytesOf(data: unknown): Uint8Array<ArrayBuffer> | undefined {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  // Node's ws hands a Buffer; copied, so the frame owns a plain ArrayBuffer.
  if (data instanceof Uint8Array) return new Uint8Array(data);
  return undefined;
}

export function screenEnd(socket: WSContext) {
  return {
    send: (data: Uint8Array<ArrayBuffer>) => socket.send(data),
    close: () => socket.close(1000, "fin"),
  };
}

type Deps = {
  auth: Auth;
  db: Database;
  link: SpawnerLink;
  relay: ScreenRelay;
  computers: Computers;
  logger: Logger;
};

/**
 * The browser's screen: noVNC connects here with its session; the spawner is
 * asked to join from the computer's side. Closing the last screen of an agent
 * gives its computer back.
 */
export function mountScreen(
  app: Hono,
  upgrade: UpgradeWebSocket,
  deps: Deps,
): void {
  const open = new Map<string, number>();
  const screens = new Hono<SessionEnv>();
  screens.use("*", requireUser(deps.auth));
  screens.get(
    "/agents/:id/screen",
    async (context, next) => {
      const agent = agentOf(
        deps.db,
        context.var.userId,
        context.req.param("id"),
      );
      const { header } = await readAgentFile(agent.filePath);
      if (header.computer !== true) {
        throw new AppError("NO_COMPUTER", "Cet agent n’a pas d’ordinateur.");
      }
      context.set("userId", agent.memberId);
      await next();
    },
    upgrade((context) => {
      const memberId = context.var.userId;
      let sessionId = "";
      return {
        async onOpen(_event, socket) {
          open.set(memberId, (open.get(memberId) ?? 0) + 1);
          sessionId = deps.relay.open(screenEnd(socket));
          try {
            const computerId = await deps.computers.computerOf(memberId);
            await deps.link.request({
              type: "screen.open",
              computerId,
              sessionId,
            });
          } catch (error) {
            deps.logger.warn({ err: error, memberId }, "Écran non ouvert");
            deps.relay.end(sessionId);
          }
        },
        onMessage(event) {
          const bytes = bytesOf(event.data);
          if (bytes) deps.relay.fromBrowser(sessionId, bytes);
        },
        onClose() {
          deps.relay.end(sessionId);
          const left = (open.get(memberId) ?? 1) - 1;
          open.set(memberId, left);
          if (left === 0) deps.computers.takeOver(memberId, false);
        },
      };
    }),
  );
  app.route("/api", screens);
}
