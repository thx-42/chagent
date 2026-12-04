import { timingSafeEqual } from "node:crypto";
import { createNodeWebSocket } from "@hono/node-ws";
import type { Hono } from "hono";
import type { SpawnerLink } from "./link.ts";

function sameToken(header: string | undefined, token: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * The spawner's own entrance: it connects out to the server with the shared
 * token. Returns what attaches WebSockets to the Node server.
 */
export function mountSpawner(
  app: Hono,
  input: { token: string; link: SpawnerLink },
) {
  const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });
  app.get(
    "/spawner",
    async (context, next) => {
      if (!sameToken(context.req.header("authorization"), input.token)) {
        return context.json(
          { code: "UNAUTHORIZED", message: "Jeton du spawner invalide." },
          401,
        );
      }
      await next();
    },
    upgradeWebSocket(() => {
      let attached: ReturnType<SpawnerLink["attach"]> | undefined;
      return {
        onOpen(_event, socket) {
          attached = input.link.attach({
            send: (data) => socket.send(data),
            close: () => socket.close(1012, "remplacé"),
          });
        },
        onMessage(event) {
          if (typeof event.data === "string") attached?.message(event.data);
        },
        onClose() {
          attached?.close();
        },
      };
    }),
  );
  return injectWebSocket;
}
