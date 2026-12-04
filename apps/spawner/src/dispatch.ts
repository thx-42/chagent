import type {
  SpawnerErrorCode,
  SpawnerMessage,
  SpawnerRequest,
} from "@chagent/shared";
import { type DockerDriver, DriverError } from "./docker-driver.ts";

/** What one request answers with, from the driver. */
function perform(driver: DockerDriver, request: SpawnerRequest) {
  switch (request.type) {
    case "computer.start":
      return driver.start(request.computerId);
    case "computer.stop":
      return driver.stop(request.computerId);
    case "computer.remove":
      return driver.remove(request.computerId, request.keepFiles);
    case "computer.inspect":
      return driver.inspect(request.computerId);
    case "exec":
      return driver.exec(request);
    case "file.read":
      return driver.readFile(request);
    case "file.write":
      return driver.writeFile(request);
    case "screen.open":
      throw new DriverError(
        "NOT_FOUND",
        "L’écran n’est pas encore relayé par ce spawner.",
      );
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
  request: SpawnerRequest,
): Promise<SpawnerMessage> {
  try {
    return { id: request.id, ok: true, result: await perform(driver, request) };
  } catch (error) {
    return { id: request.id, ok: false, error: errorOf(error) };
  }
}
