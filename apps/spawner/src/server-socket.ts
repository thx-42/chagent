import WebSocket from "ws";
import { DriverError } from "./docker-runtime.ts";

/** The server's side of one live session, opened with the spawner's token. */
export function serverSocket(
  url: string,
  token: string,
  kind: string,
): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    socket.once("open", () => resolve(socket));
    socket.once("error", (error) =>
      reject(
        new DriverError(
          "DOCKER_FAILED",
          `${kind} session refused: ${error.message}`,
        ),
      ),
    );
  });
}
