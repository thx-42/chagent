import { setTimeout as sleep } from "node:timers/promises";
import type { SpawnerLink } from "../../computers/link.ts";
import { AppError } from "../../errors.ts";
import { exec, fingerprintOf, openSsh, type SshTarget } from "../ssh-probe.ts";
import {
  type BoatClient,
  BoatError,
  type BoatSsh,
  type BoatState,
} from "./boat.ts";
import { BootFailure } from "./vm-boot.ts";

/** Between two looks, and the moment waiting stops. */
export type BoatWait = { pollMs: number; deadline: number };

/** Commands, SSH and prompts work at once in these (docs.boat.dev/readiness). */
export const readyStates: BoatState[] = ["ready", "idle", "running"];

function late(wait: BoatWait): boolean {
  return Date.now() >= wait.deadline;
}

/** Looks at the sandbox until it is in one of the wanted states. */
export async function waitForSandbox(
  boat: BoatClient,
  id: string,
  wanted: BoatState[],
  wait: BoatWait,
): Promise<void> {
  for (;;) {
    const { state, error } = await boat.state(id);
    if (wanted.includes(state)) return;
    if (state === "error" || state === "cancelled") {
      throw new BootFailure(error ?? `sandbox ${id} is ${state}`);
    }
    if (late(wait)) throw new BootFailure(`sandbox ${id} is ${state}`);
    await sleep(wait.pollMs);
  }
}

/** `sshkey`, again while boat says the sandbox is still restoring (409). */
export async function authorizeKey(
  boat: BoatClient,
  id: string,
  publicKey: string,
  wait: BoatWait,
): Promise<BoatSsh> {
  for (;;) {
    try {
      return await boat.sshKey(id, publicKey);
    } catch (error) {
      if (!(error instanceof BoatError && error.status === 409)) throw error;
      if (late(wait)) throw new BootFailure(error.boatCode);
      await sleep(wait.pollMs);
    }
  }
}

/** The OpenSSH fingerprint of a public host key line ("ssh-ed25519 AAAA…"). */
export function fingerprintOfLine(line: string): string {
  const blob = Buffer.from(line.trim().split(/\s+/)[1] ?? "", "base64");
  return fingerprintOf(blob);
}

/**
 * Waits for SSH, with the host key the API gave, then for Docker, which
 * comes a few seconds after "ready". A different key is refused at once.
 */
export async function waitForDocker(
  target: SshTarget,
  fingerprint: string,
  wait: BoatWait,
): Promise<void> {
  for (;;) {
    try {
      const { client } = await openSsh(target, {
        expectFingerprint: fingerprint,
        timeoutMs: Math.max(1_000, Math.min(10_000, wait.pollMs * 4)),
      });
      try {
        const docker = await exec(
          client,
          "docker info --format '{{.ServerVersion}}'",
        );
        if (docker.code === 0) return;
      } finally {
        client.end();
      }
    } catch (error) {
      if (!(error instanceof AppError && error.code === "SSH_UNREACHABLE")) {
        throw error;
      }
    }
    if (late(wait)) throw new BootFailure(`no Docker on ${target.host}`);
    await sleep(wait.pollMs);
  }
}

/** Waits for chagent-node to connect back through the tunnel. */
export async function waitForLink(
  link: Pick<SpawnerLink, "connected">,
  wait: BoatWait,
): Promise<void> {
  while (!link.connected()) {
    if (late(wait)) throw new BootFailure("chagent-node did not connect");
    await sleep(Math.min(wait.pollMs, 500));
  }
}
