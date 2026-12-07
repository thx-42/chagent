import type { SpawnerResult } from "@chagent/shared";
import type Docker from "dockerode";
import type { Container } from "dockerode";
import { execIn, readFileIn, writeFileIn } from "./docker-files.ts";
import { DriverError, failed, statusCodeOf } from "./docker-runtime.ts";
import { projectContainerName } from "./project-names.ts";

/** The project's container runs its files as `dev`, in /workspace (D-137). */
const PROJECT_USER = "dev";
const WORKSPACE = "/workspace";

async function projectContainer(
  docker: Docker,
  projectId: string,
): Promise<Container> {
  const container = docker.getContainer(projectContainerName(projectId));
  try {
    await container.inspect();
    return container;
  } catch (error) {
    if (statusCodeOf(error) === 404) {
      throw new DriverError(
        "NOT_FOUND",
        `Project "${projectId}" does not exist: start it before this action.`,
      );
    }
    throw failed("inspecting the project container", error);
  }
}

export async function execInProject(
  docker: Docker,
  input: {
    projectId: string;
    command: string;
    cwd?: string | undefined;
    timeoutMs: number;
  },
): Promise<SpawnerResult<"project.exec">> {
  const container = await projectContainer(docker, input.projectId);
  return execIn(
    { docker, container, user: PROJECT_USER, cwd: WORKSPACE },
    input,
  );
}

export async function readProjectFile(
  docker: Docker,
  input: { projectId: string; path: string; maxBytes: number },
): Promise<SpawnerResult<"project.file.read">> {
  const container = await projectContainer(docker, input.projectId);
  return readFileIn(
    { docker, container, user: PROJECT_USER, cwd: WORKSPACE },
    input,
  );
}

export async function writeProjectFile(
  docker: Docker,
  input: { projectId: string; path: string; content: string },
): Promise<SpawnerResult<"project.file.write">> {
  const container = await projectContainer(docker, input.projectId);
  return writeFileIn(
    { docker, container, user: PROJECT_USER, cwd: WORKSPACE },
    input,
  );
}
