import { connect as connectTcp, type Socket } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "ws";
import { DriverError } from "./docker-driver.ts";
import { containerName } from "./names.ts";

const vncPort = 5900;
const vncWaitMs = 20_000;

function tryVnc(host: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connectTcp({ host, port: vncPort });
    socket.once("connect", () => resolve(socket));
    socket.once("error", reject);
  });
}

/** A computer that just started opens its VNC port a few seconds later. */
async function vncOf(host: string): Promise<Socket> {
  const deadline = Date.now() + vncWaitMs;
  for (;;) {
    try {
      return await tryVnc(host);
    } catch (error) {
      if (Date.now() > deadline) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new DriverError(
          "TIMEOUT",
          `Écran injoignable (${reason}) : le computer est-il démarré ?`,
        );
      }
      await sleep(500);
    }
  }
}

/** The server's side of one screen session, opened with the spawner's token. */
function serverSocket(url: string, token: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    socket.once("open", () => resolve(socket));
    socket.once("error", (error) =>
      reject(
        new DriverError(
          "DOCKER_FAILED",
          `Session d’écran refusée : ${error.message}`,
        ),
      ),
    );
  });
}

function pipe(vnc: Socket, socket: WebSocket): void {
  vnc.on("data", (chunk: Buffer) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(chunk);
  });
  socket.on("message", (data: WebSocket.RawData) => {
    if (Array.isArray(data)) vnc.write(Buffer.concat(data));
    else if (data instanceof ArrayBuffer) vnc.write(new Uint8Array(data));
    else vnc.write(data);
  });
  vnc.on("close", () => socket.close());
  vnc.on("error", () => socket.close());
  socket.on("close", () => vnc.destroy());
  socket.on("error", () => vnc.destroy());
}

/**
 * Joins a screen session: the computer's VNC port, on the computers' network,
 * piped to a socket to the server for this session. Either end closing
 * closes the other.
 */
export async function openScreen(input: {
  spawnerUrl: string;
  token: string;
  computerId: string;
  sessionId: string;
}): Promise<void> {
  const vnc = await vncOf(containerName(input.computerId));
  const url = `${input.spawnerUrl}/screen/${encodeURIComponent(input.sessionId)}`;
  try {
    pipe(vnc, await serverSocket(url, input.token));
  } catch (error) {
    vnc.destroy();
    throw error;
  }
}
