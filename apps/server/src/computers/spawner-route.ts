import { devicePairedSchema, devicePairSchema } from "@chagent/shared";
import { createNodeWebSocket } from "@hono/node-ws";
import { type Context, Hono, type Next } from "hono";
import type { UpgradeWebSocket } from "hono/ws";
import { jsonBody } from "../api/validate.ts";
import type { DevicePairing } from "../machines/device-pairing.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { deviceInstallRoutes } from "./device-install.ts";
import type { SpawnerLink } from "./link.ts";
import type { ProcessRelay } from "./process-relay.ts";
import type { ScreenRelay } from "./screen-relay.ts";
import { bytesOf, screenEnd } from "./screen-route.ts";

type Links = Pick<MachineLinks, "of" | "machineOfToken">;

type SpawnerEnv = {
  Variables: {
    machineId: string;
  };
};

function tokenOf(header: string | undefined): string | undefined {
  const prefix = "Bearer ";
  if (!header?.startsWith(prefix)) return undefined;
  return header.slice(prefix.length);
}

function checkToken(machineOfToken: Links["machineOfToken"]) {
  return async (context: Context<SpawnerEnv>, next: Next) => {
    const token = tokenOf(context.req.header("authorization"));
    const machineId = token === undefined ? undefined : machineOfToken(token);
    if (machineId === undefined) {
      return context.json(
        { code: "UNAUTHORIZED", message: "Jeton du spawner invalide." },
        401,
      );
    }
    context.set("machineId", machineId);
    await next();
  };
}

/**
 * The spawner's own entrances: its control link, and one socket per screen
 * session and per process. Each spawner's token names its machine.
 */
export function mountSpawner(
  app: Hono,
  input: {
    links: Links;
    relay?: ScreenRelay;
    processes?: ProcessRelay;
    /** A computer pairs itself by exchanging an administrator's code (D-174). */
    pairing?: Pick<DevicePairing, "redeem">;
    /** Where a computer downloads the install script and chagent-node (D-174). */
    install?: { origin: string; bundlePath: string };
  },
) {
  const sockets = createNodeWebSocket({ app });
  const { upgradeWebSocket } = sockets;
  const routes = new Hono<SpawnerEnv>();
  if (input.pairing) {
    const { pairing } = input;
    routes.post("/spawner/pair", jsonBody(devicePairSchema), (context) => {
      const paired = pairing.redeem(context.req.valid("json"));
      return context.json(devicePairedSchema.parse(paired), 201);
    });
  }
  if (input.install) app.route("/", deviceInstallRoutes(input.install));
  routes.get(
    "/spawner",
    checkToken(input.links.machineOfToken),
    upgradeWebSocket((context) => {
      const link = input.links.of(context.get("machineId"));
      let attached: ReturnType<SpawnerLink["attach"]> | undefined;
      return {
        onOpen(_event, socket) {
          attached = link.attach({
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
    routes.get(
      "/spawner/screen/:session",
      checkToken(input.links.machineOfToken),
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
  if (input.processes) {
    mountProcesses(routes, upgradeWebSocket, input, input.processes);
  }
  app.route("/", routes);
  return sockets;
}

/** A process's socket: binary frames are its output, text frames its errors. */
function mountProcesses(
  app: Hono<SpawnerEnv>,
  upgrade: UpgradeWebSocket,
  input: { links: Links },
  processes: ProcessRelay,
) {
  app.get(
    "/spawner/process/:session",
    checkToken(input.links.machineOfToken),
    upgrade((context) => {
      const sessionId = context.req.param("session") ?? "";
      return {
        onOpen(_event, socket) {
          if (!processes.join(sessionId, screenEnd(socket))) socket.close();
        },
        onMessage(event) {
          if (typeof event.data === "string") {
            processes.fromSpawnerText(sessionId, event.data);
            return;
          }
          const bytes = bytesOf(event.data);
          if (bytes) processes.fromSpawner(sessionId, bytes);
        },
        onClose() {
          processes.end(sessionId);
        },
      };
    }),
  );
}
