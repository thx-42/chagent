import type { Duplex } from "node:stream";
import type Docker from "dockerode";
import type { ContainerInspectInfo, Exec } from "dockerode";
import type WebSocket from "ws";
import { DriverError, failed, statusCodeOf } from "./docker-runtime.ts";
import { relayTty } from "./process.ts";
import { projectContainerName } from "./project-names.ts";
import { serverSocket } from "./server-socket.ts";

export type TerminalOpenInput = {
  spawnerUrl: string;
  token: string;
  projectId: string;
  sessionId: string;
  cols: number;
  rows: number;
};

/** The live terminal of each session, so a resize request finds its exec. */
const terminals = new Map<string, Exec>();

function notFound(projectId: string): DriverError {
  return new DriverError(
    "NOT_FOUND",
    `Project "${projectId}" does not exist: start it before opening a terminal.`,
  );
}

async function assertRunning(docker: Docker, projectId: string): Promise<void> {
  const container = docker.getContainer(projectContainerName(projectId));
  let info: ContainerInspectInfo;
  try {
    info = await container.inspect();
  } catch (error) {
    if (statusCodeOf(error) === 404) throw notFound(projectId);
    throw failed("inspecting the project container", error);
  }
  if (!info.State.Running) {
    throw new DriverError(
      "NOT_FOUND",
      `Project "${projectId}" is not running: start it before opening a terminal.`,
    );
  }
}

/**
 * Opens an interactive terminal as `dev` in the project's environment, sizes
 * it, then joins its raw pseudo-terminal stream to the socket the server waits
 * for on `sessionId`.
 */
export async function openTerminal(
  docker: Docker,
  input: TerminalOpenInput,
): Promise<void> {
  await assertRunning(docker, input.projectId);
  const container = docker.getContainer(projectContainerName(input.projectId));
  let exec: Exec;
  let stream: Duplex;
  try {
    exec = await container.exec({
      Cmd: ["bash", "-l"],
      User: "dev",
      WorkingDir: "/workspace",
      Env: ["TERM=xterm-256color", "HOME=/home/dev"],
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: true,
    });
    stream = await exec.start({ hijack: true, stdin: true });
  } catch (error) {
    throw failed("opening the terminal", error);
  }
  try {
    await exec.resize({ w: input.cols, h: input.rows });
  } catch (error) {
    stream.destroy();
    throw failed("resizing the terminal", error);
  }
  const url = `${input.spawnerUrl}/process/${encodeURIComponent(input.sessionId)}`;
  let socket: WebSocket;
  try {
    socket = await serverSocket(url, input.token, "Terminal");
  } catch (error) {
    stream.destroy();
    throw error;
  }
  terminals.set(input.sessionId, exec);
  const forget = () => {
    if (terminals.get(input.sessionId) === exec) {
      terminals.delete(input.sessionId);
    }
  };
  stream.once("close", forget);
  stream.once("end", forget);
  relayTty(stream, socket);
}

/** Changes the size of an open terminal; an unknown session says what to do. */
export async function resizeTerminal(
  sessionId: string,
  cols: number,
  rows: number,
): Promise<void> {
  const exec = terminals.get(sessionId);
  if (!exec) {
    throw new DriverError(
      "NOT_FOUND",
      `Terminal session "${sessionId}" is not open: open a terminal before resizing it.`,
    );
  }
  try {
    await exec.resize({ w: cols, h: rows });
  } catch (error) {
    throw failed("resizing the terminal", error);
  }
}
