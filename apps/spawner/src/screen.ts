import { connect as connectTcp } from "node:net";
import WebSocket from "ws";
import { DriverError } from "./docker-driver.ts";
import { containerName } from "./names.ts";

const vncPort = 5900;

/**
 * Joins a screen session: a socket to the server for this session, piped to
 * the computer's VNC port on the computers' network. Resolves once both ends
 * are open; either end closing closes the other.
 */
export function openScreen(input: {
  spawnerUrl: string;
  token: string;
  computerId: string;
  sessionId: string;
}): Promise<void> {
  const host = containerName(input.computerId);
  const url = `${input.spawnerUrl}/screen/${encodeURIComponent(input.sessionId)}`;
  return new Promise((resolve, reject) => {
    const vnc = connectTcp({ host, port: vncPort });
    const socket = new WebSocket(url, {
      headers: { authorization: `Bearer ${input.token}` },
    });
    let opened = 0;
    const ready = () => {
      opened += 1;
      if (opened === 2) resolve();
    };
    const fail = (error: Error) => {
      vnc.destroy();
      socket.terminate();
      reject(
        new DriverError(
          "DOCKER_FAILED",
          `Écran injoignable (${error.message}) : le computer est-il démarré ?`,
        ),
      );
    };
    vnc.once("connect", ready);
    socket.once("open", ready);
    vnc.once("error", fail);
    socket.once("error", fail);
    vnc.on("data", (chunk: Buffer) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(chunk);
    });
    socket.on("message", (data: WebSocket.RawData) => {
      if (Array.isArray(data)) vnc.write(Buffer.concat(data));
      else if (data instanceof ArrayBuffer) vnc.write(new Uint8Array(data));
      else vnc.write(data);
    });
    vnc.on("close", () => socket.close());
    socket.on("close", () => vnc.destroy());
  });
}
