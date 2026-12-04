import { DriverError } from "./docker-runtime.ts";

/** Only lowercase letters, digits and dashes, so names stay safe for Docker. */
export const COMPUTER_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export const COMPUTER_LABEL = "chagent.computer";

const prefix = "chagent-computer-";

export function isValidComputerId(id: string): boolean {
  return COMPUTER_ID_PATTERN.test(id);
}

export function assertComputerId(id: string): void {
  if (!isValidComputerId(id)) {
    throw new DriverError(
      "NOT_FOUND",
      `Invalid computer "${id}": the id must have 1 to 64 characters among a-z, 0-9 and -`,
    );
  }
}

export function containerName(id: string): string {
  assertComputerId(id);
  return prefix + id;
}

export function volumeName(id: string): string {
  return containerName(id);
}

/** The `mcp` user's home, kept apart from the agent's files. */
export function mcpVolumeName(id: string): string {
  return `${containerName(id)}-mcp`;
}

export function computerLabels(id: string): Record<string, string> {
  assertComputerId(id);
  return { [COMPUTER_LABEL]: id };
}
