import { DriverError } from "./docker-runtime.ts";
import { COMPUTER_ID_PATTERN } from "./names.ts";

export const PROJECT_LABEL = "chagent.project";

const prefix = "chagent-project-";

export function isValidProjectId(id: string): boolean {
  return COMPUTER_ID_PATTERN.test(id);
}

export function assertProjectId(id: string): void {
  if (!isValidProjectId(id)) {
    throw new DriverError(
      "NOT_FOUND",
      `Invalid project "${id}": the id must have 1 to 64 characters among a-z, 0-9 and -`,
    );
  }
}

export function projectContainerName(id: string): string {
  assertProjectId(id);
  return prefix + id;
}

/** The repository, kept when the environment is rebuilt. */
export function projectWorkspaceVolume(id: string): string {
  return `${projectContainerName(id)}-workspace`;
}

/** What the `dev` user installs; lost when the environment is archived. */
export function projectHomeVolume(id: string): string {
  return `${projectContainerName(id)}-home`;
}

/** A network of its own, so a project never reaches chagent's. */
export function projectNetwork(id: string): string {
  return projectContainerName(id);
}

export function projectLabels(id: string): Record<string, string> {
  assertProjectId(id);
  return { [PROJECT_LABEL]: id };
}
