import type { Duplex } from "node:stream";
import type Docker from "dockerode";
import type WebSocket from "ws";
import { DriverError, failed, statusCodeOf } from "./docker-runtime.ts";
import { relayBytes } from "./process.ts";
import { projectContainerName } from "./project-names.ts";
import { serverSocket } from "./server-socket.ts";

export type PortTunnelInput = {
  spawnerUrl: string;
  token: string;
  projectId: string;
  port: number;
  sessionId: string;
};

async function runningProject(
  docker: Docker,
  projectId: string,
): Promise<Docker.Container> {
  const container = docker.getContainer(projectContainerName(projectId));
  let running: boolean;
  try {
    running = (await container.inspect()).State.Running;
  } catch (error) {
    if (statusCodeOf(error) !== 404) {
      throw failed("inspecting the project container", error);
    }
    running = false;
  }
  if (!running) {
    throw new DriverError(
      "NOT_FOUND",
      `Project "${projectId}" is not running: start it before opening its preview.`,
    );
  }
  return container;
}

/**
 * One TCP connection to `127.0.0.1:<port>` inside the project (D-170). Dev
 * servers often listen on loopback only, which only a process in the
 * project's network namespace reaches: `socat` there carries the bytes over
 * Docker exec, joined to the server's relay for this session.
 */
export async function openPortTunnel(
  docker: Docker,
  input: PortTunnelInput,
): Promise<void> {
  const container = await runningProject(docker, input.projectId);
  let stream: Duplex;
  try {
    const exec = await container.exec({
      Cmd: ["socat", "-", `TCP:127.0.0.1:${input.port}`],
      User: "dev",
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
    });
    stream = await exec.start({ hijack: true, stdin: true });
  } catch (error) {
    throw failed("opening a connection to the project's port", error);
  }
  const url = `${input.spawnerUrl}/screen/${encodeURIComponent(input.sessionId)}`;
  let socket: WebSocket;
  try {
    socket = await serverSocket(url, input.token, "Preview");
  } catch (error) {
    stream.destroy();
    throw error;
  }
  relayBytes(stream, socket, (source, stdout, stderr) =>
    docker.modem.demuxStream(source, stdout, stderr),
  );
}
