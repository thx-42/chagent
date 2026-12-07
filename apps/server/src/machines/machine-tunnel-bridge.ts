import { connect as tcpConnect } from "node:net";
import type { Logger } from "pino";
import type { Client, ClientChannel } from "ssh2";

/** The bridge between a forwarded connection and this server's HTTP port. */
export function bridge(
  channel: ClientChannel,
  serverPort: number,
  machineId: string,
  logger: Logger,
): void {
  const socket = tcpConnect({ host: "127.0.0.1", port: serverPort });
  socket.on("error", (error) => {
    logger.warn({ err: error, machineId }, "Machine tunnel bridge failed");
    channel.destroy();
  });
  channel.on("error", (error: Error) => {
    logger.warn({ err: error, machineId }, "Machine tunnel channel failed");
    socket.destroy();
  });
  socket.on("close", () => channel.destroy());
  channel.on("close", () => socket.destroy());
  socket.pipe(channel);
  channel.pipe(socket);
}

/** Closes one client and waits for it, at most a second. */
export function closeClient(client: Client): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 1_000);
    timer.unref();
    client.once("close", finish);
    client.end();
  });
}
