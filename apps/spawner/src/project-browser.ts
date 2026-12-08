import type { SpawnerResult } from "@chagent/shared";
import type Docker from "dockerode";
import type { Container, ContainerCreateOptions } from "dockerode";
import { DriverError, failed, HOME, statusCodeOf } from "./docker-runtime.ts";
import { assertProjectId, projectContainerName } from "./project-names.ts";

/** Kept apart from `chagent.project`, so the browser is never taken for a project. */
export const PROJECT_BROWSER_LABEL = "chagent.project-browser";

/** What the browser shares with an agent's computer: its image and its limits. */
export type BrowserOptions = {
  image: string;
  memoryBytes: number;
  nanoCpus: number;
};

const SHM_SIZE = 1024 * 1024 * 1024;

export function projectBrowserName(projectId: string): string {
  return `${projectContainerName(projectId)}-browser`;
}

/**
 * The browser of a project (D-142): a computer in the project's network
 * namespace, so `localhost:<port>` reaches its dev server. No files of its own
 * are kept: it is removed when the panel closes.
 */
export function browserContainerConfig(
  projectId: string,
  options: BrowserOptions,
): ContainerCreateOptions {
  assertProjectId(projectId);
  return {
    name: projectBrowserName(projectId),
    Image: options.image,
    Labels: { [PROJECT_BROWSER_LABEL]: projectId },
    WorkingDir: HOME,
    HostConfig: {
      NetworkMode: `container:${projectContainerName(projectId)}`,
      Memory: options.memoryBytes,
      NanoCpus: options.nanoCpus,
      ShmSize: SHM_SIZE,
      SecurityOpt: ["no-new-privileges"],
      RestartPolicy: { Name: "no" },
    },
  };
}

/** Throws a clear NOT_FOUND unless the container runs. */
async function assertRunning(
  container: Container,
  message: string,
): Promise<void> {
  let running = false;
  try {
    running = (await container.inspect()).State.Running;
  } catch (error) {
    if (statusCodeOf(error) !== 404) {
      throw failed("inspecting a project container", error);
    }
  }
  if (!running) throw new DriverError("NOT_FOUND", message);
}

export function assertProjectRunning(
  docker: Docker,
  projectId: string,
): Promise<void> {
  return assertRunning(
    docker.getContainer(projectContainerName(projectId)),
    `Project "${projectId}" is not running: start it before opening its browser.`,
  );
}

/** The browser's container, once it runs; a clear error otherwise. */
export async function runningBrowser(
  docker: Docker,
  projectId: string,
): Promise<Container> {
  const container = docker.getContainer(projectBrowserName(projectId));
  await assertRunning(
    container,
    `The browser of project "${projectId}" is not running: open the Browser panel first.`,
  );
  return container;
}

async function removeContainer(container: Container): Promise<void> {
  try {
    await container.remove({ force: true, v: true });
  } catch (error) {
    if (statusCodeOf(error) !== 404) {
      throw failed("removing the project's browser", error);
    }
  }
}

/** Whether the browser already runs; a stopped one is removed to start afresh. */
async function alreadyRunning(container: Container): Promise<boolean> {
  try {
    if ((await container.inspect()).State.Running) return true;
  } catch (error) {
    if (statusCodeOf(error) === 404) return false;
    throw failed("inspecting the project's browser", error);
  }
  await removeContainer(container);
  return false;
}

export async function startBrowser(
  docker: Docker,
  options: BrowserOptions,
  projectId: string,
): Promise<SpawnerResult<"project.browser.start">> {
  await assertProjectRunning(docker, projectId);
  const name = projectBrowserName(projectId);
  if (await alreadyRunning(docker.getContainer(name))) {
    return { state: "running" };
  }
  let container: Container;
  try {
    container = await docker.createContainer(
      browserContainerConfig(projectId, options),
    );
  } catch (error) {
    if (statusCodeOf(error) !== 409) {
      throw failed("creating the project's browser", error);
    }
    container = docker.getContainer(name);
  }
  try {
    await container.start();
  } catch (error) {
    if (statusCodeOf(error) !== 304) {
      throw failed("starting the project's browser", error);
    }
  }
  return { state: "running" };
}

export async function stopBrowser(
  docker: Docker,
  projectId: string,
): Promise<SpawnerResult<"project.browser.stop">> {
  await removeContainer(docker.getContainer(projectBrowserName(projectId)));
  return { state: "absent" };
}
