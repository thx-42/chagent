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
      `Computer « ${id} » invalide : l'identifiant doit contenir de 1 à 64 caractères parmi a-z, 0-9 et -`,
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

export function computerLabels(id: string): Record<string, string> {
  assertComputerId(id);
  return { [COMPUTER_LABEL]: id };
}
