import { timingSafeEqual } from "node:crypto";
import { createNodeWebSocket } from "@hono/node-ws";
import type { Context, Hono, Next } from "hono";
import type { SpawnerLink } from "./link.ts";
import type { ScreenRelay } from "./screen-relay.ts";
import { bytesOf, screenEnd } from "./screen-route.ts";

function sameToken(header: string | undefined, token: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function checkToken(token: string) {
  return async (context: Context, next: Next) => {
    if (!sameToken(context.req.header("authorization"), token)) {
      return context.json(
        { code: "UNAUTHORIZED", message: "Jeton du spawner invalide." },
        401,
      );
    }
    await next();
  };
}

/**
 * The spawner's own entrances, with the shared token: its control link, and
 * one socket per screen session. Returns the WebSocket helpers.
 */
export function mountSpawner(
  app: Hono,
  input: { token: string; link: SpawnerLink; relay?: ScreenRelay },
) {
  const sockets = createNodeWebSocket({ app });
  const { upgradeWebSocket } = sockets;
  app.get(
    "/spawner",
    checkToken(input.token),
    upgradeWebSocket(() => {
      let attached: ReturnType<SpawnerLink["attach"]> | undefined;
      return {
        onOpen(_event, socket) {
          attached = input.link.attach({
            send: (data) => socket.send(data),
            close: () => socket.close(1012, "replaced"),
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
  const { relay } = input;
  if (relay) {
    app.get(
      "/spawner/screen/:session",
      checkToken(input.token),
      upgradeWebSocket((context) => {
        const sessionId = context.req.param("session") ?? "";
        return {
          onOpen(_event, socket) {
            if (!relay.join(sessionId, screenEnd(socket))) socket.close();
          },
          onMessage(event) {
            const bytes = bytesOf(event.data);
            if (bytes) relay.fromSpawner(sessionId, bytes);
          },
          onClose() {
            relay.end(sessionId);
          },
        };
      }),
    );
  }
  return sockets;
}
