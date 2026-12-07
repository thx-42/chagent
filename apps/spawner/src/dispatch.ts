import type {
  SpawnerErrorCode,
  SpawnerMessage,
  SpawnerRequest,
} from "@chagent/shared";
import { type DockerDriver, DriverError } from "./docker-driver.ts";
import { resizeTerminal } from "./terminal.ts";

type ProcessRequest = Extract<SpawnerRequest, { type: "process.open" }>;
type TerminalOpenRequest = Extract<
  SpawnerRequest,
  { type: "project.terminal.open" }
>;

/** How the spawner joins a live session to the server. */
export type Openers = {
  screen(computerId: string, sessionId: string): Promise<void>;
  process(request: ProcessRequest): Promise<void>;
  terminal(request: TerminalOpenRequest): Promise<void>;
};

/** What one request answers with, from the driver. */
async function perform(
  driver: DockerDriver,
  openers: Openers,
  request: SpawnerRequest,
) {
  switch (request.type) {
    case "machine.describe":
      return driver.describe();
    case "machine.usage":
      return driver.usage();
    case "computer.start":
      return driver.start(request.computerId);
    case "computer.stop":
      return driver.stop(request.computerId);
    case "computer.remove":
      return driver.remove(request.computerId, request.keepFiles);
    case "computer.inspect":
      return driver.inspect(request.computerId);
    case "project.start":
      return driver.projects.start(request);
    case "project.stop":
      return driver.projects.stop(request.projectId);
    case "project.inspect":
      return driver.projects.inspect(request.projectId);
    case "project.remove":
      return driver.projects.remove(request.projectId, request.keepFiles);
    case "project.exec":
      return driver.projects.exec(request);
    case "project.file.read":
      return driver.projects.readFile(request);
    case "project.file.write":
      return driver.projects.writeFile(request);
    case "exec":
      return driver.exec(request);
    case "file.read":
      return driver.readFile(request);
    case "file.write":
      return driver.writeFile(request);
    case "screen.open":
      await openers.screen(request.computerId, request.sessionId);
      return {};
    case "process.open":
      await openers.process(request);
      return {};
    case "project.terminal.open":
      await openers.terminal(request);
      return {};
    case "project.terminal.resize":
      await resizeTerminal(request.sessionId, request.cols, request.rows);
      return {};
  }
}

function errorOf(error: unknown): { code: SpawnerErrorCode; message: string } {
  if (error instanceof DriverError) {
    return { code: error.code, message: error.message.slice(0, 2000) };
  }
  const detail = error instanceof Error ? error.message : String(error);
  return {
    code: "DOCKER_FAILED",
    message: `Échec inattendu du spawner : ${detail}`.slice(0, 2000),
  };
}

/** Answers a request; a failure becomes an error reply, never a throw. */
export async function dispatch(
  driver: DockerDriver,
  openers: Openers,
  request: SpawnerRequest,
): Promise<SpawnerMessage> {
  try {
    const result = await perform(driver, openers, request);
    return { id: request.id, ok: true, result };
  } catch (error) {
    return { id: request.id, ok: false, error: errorOf(error) };
  }
}
