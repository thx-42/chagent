import { eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../../db/database.ts";
import { machine, project } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import type { createVault } from "../../vault/vault.ts";
import {
  installOnMachine,
  type MachineInstallDeps,
} from "../install-on-machine.ts";
import { refreshMachine } from "../local-machine.ts";
import type { MachineLinks } from "../machine-links.ts";
import { sshPrivateKey } from "../ssh-key.ts";
import { boatOf } from "./accounts.ts";
import type { BoatClient } from "./boat.ts";
import { boatSizeFor } from "./boat.ts";
import {
  authorizeKey,
  type BoatWait,
  fingerprintOfLine,
  readyStates,
  waitForDocker,
  waitForLink,
  waitForSandbox,
} from "./boat-boot.ts";
import {
  boatMachineOf,
  type MachineRow,
  markBoatRunning,
  markBoatStopped,
  saveBoatAddress,
  saveSandboxId,
} from "./boat-machine.ts";
import { hostnameOf, publicLineOf } from "./create-machine.ts";
import { BootFailure } from "./vm-boot.ts";

export type BoatDeps = {
  db: Database;
  vault: ReturnType<typeof createVault>;
  logger?: Logger | undefined;
  install: MachineInstallDeps;
  links: Pick<MachineLinks, "of">;
};

type ProjectRow = typeof project.$inferSelect;

function timing(deps: BoatDeps): BoatWait {
  const options = deps.install.vm ?? {};
  return {
    pollMs: options.pollMs ?? 2_000,
    deadline: Date.now() + (options.bootTimeoutMs ?? 10 * 60_000),
  };
}

function clientOf(deps: BoatDeps, machineId: string, userId: string) {
  const found = boatMachineOf(deps.db, machineId);
  if (!found) return undefined;
  const boat = boatOf(
    { db: deps.db, vault: deps.vault, options: deps.install.vm },
    found.account,
    userId,
  );
  return { boat, machine: found.machine };
}

/** Creates the sandbox the first time, else resumes it, at the project's size. */
async function sandboxUp(
  deps: BoatDeps,
  boat: BoatClient,
  row: { machine: MachineRow; project: ProjectRow },
  wait: BoatWait,
): Promise<string> {
  const size = boatSizeFor(row.project.cpus, row.project.memoryBytes);
  let id = row.machine.externalId;
  if (id === null) {
    const labels = { "managed-by": "chagent", project: row.project.id };
    const name = hostnameOf(row.project.name);
    const idempotencyKey = `chagent-${row.machine.id}`;
    id = (await boat.create({ name, size, labels, idempotencyKey })).id;
    saveSandboxId(deps.db, row.machine.id, id);
  } else {
    const { state } = await boat.state(id);
    if (state === "archiving") {
      await waitForSandbox(boat, id, ["archived"], wait);
    }
    if (state === "archiving" || state === "archived") {
      await boat.resume(id, size);
    }
  }
  markBoatRunning(deps.db, row.machine.id, size);
  await waitForSandbox(boat, id, readyStates, wait);
  return id;
}

/**
 * Authorizes our key, trusts only the host key boat's API gives (D-136),
 * installs or updates chagent-node, then waits for it to connect back.
 */
async function connectSandbox(
  deps: BoatDeps,
  input: { boat: BoatClient; row: MachineRow; id: string; userId: string },
  wait: BoatWait,
): Promise<void> {
  const { row } = input;
  if (!row.keyRef || !row.workspaceId) {
    throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
  }
  const privateKey = sshPrivateKey(deps, {
    workspaceId: row.workspaceId,
    keyRef: row.keyRef,
    userId: input.userId,
  });
  const ssh = await authorizeKey(
    input.boat,
    input.id,
    publicLineOf(privateKey),
    wait,
  );
  const fingerprint = fingerprintOfLine(ssh.hostKey);
  saveBoatAddress(deps.db, row.id, { ...ssh, fingerprint });
  await waitForDocker({ ...ssh, privateKey }, fingerprint, wait);
  await deps.install.tunnels?.forget?.(row.id);
  const { steps } = await installOnMachine({
    ...deps,
    machineId: row.id,
    userId: input.userId,
  });
  const failed = steps.find((step) => step.state === "failed");
  if (failed) throw new BootFailure(failed.detail ?? failed.key);
  const link = deps.links.of(row.id);
  await waitForLink(link, wait);
  await refreshMachine(deps.db, link, row.id, deps.logger);
}

/** A sandbox left running after a failed start would bill: stop it, say why. */
async function stopAfterFailure(
  deps: BoatDeps,
  boat: BoatClient,
  machineId: string,
): Promise<void> {
  const id = deps.db
    .select({ externalId: machine.externalId })
    .from(machine)
    .where(eq(machine.id, machineId))
    .get()?.externalId;
  if (!id) return;
  try {
    markBoatStopped(deps.db, machineId);
    await boat.stop(id);
  } catch (error) {
    deps.logger?.error(
      { err: error, machineId },
      "A boat sandbox could not be stopped after a failed start",
    );
  }
}

/**
 * Brings up a project's boat VM before the project starts on it; nothing
 * for a project on any other machine. Opened as the person who clicked.
 */
export async function bringUpBoat(
  deps: BoatDeps,
  projectRow: ProjectRow,
  userId: string,
): Promise<void> {
  const found = clientOf(deps, projectRow.machineId, userId);
  if (!found) return;
  const { boat, machine: row } = found;
  const link = deps.links.of(row.id);
  if (row.externalId && row.state === "online" && link.connected()) return;
  const wait = timing(deps);
  try {
    const id = await sandboxUp(
      deps,
      boat,
      { machine: row, project: projectRow },
      wait,
    );
    await connectSandbox(deps, { boat, row, id, userId }, wait);
  } catch (error) {
    await stopAfterFailure(deps, boat, row.id);
    if (error instanceof BootFailure) {
      throw new AppError("VM_BOOT_FAILED", "machines:errors.vmBootFailed", {
        params: { detail: error.message },
        cause: error,
      });
    }
    throw error;
  }
}

/** Stops a project's boat VM once its container is stopped: boat keeps the disk. */
export async function stopBoat(
  deps: BoatDeps,
  machineId: string,
  userId: string,
): Promise<void> {
  const found = clientOf(deps, machineId, userId);
  if (!found?.machine.externalId) return;
  await deps.install.tunnels?.forget?.(machineId);
  markBoatStopped(deps.db, machineId);
  await found.boat.stop(found.machine.externalId);
}

/**
 * Deletes a project on boat: its sandbox, then the project and its machine.
 * False when the project is on another machine.
 */
export async function deleteBoatProject(
  deps: BoatDeps,
  input: { projectId: string; confirm: string; userId: string },
): Promise<boolean> {
  const row = deps.db
    .select()
    .from(project)
    .where(eq(project.id, input.projectId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const found = clientOf(deps, row.machineId, input.userId);
  if (!found) return false;
  if (input.confirm !== row.name) {
    throw new AppError("PROJECT_CONFIRM", "projects:errors.confirm");
  }
  await deps.install.tunnels?.forget?.(row.machineId);
  if (found.machine.externalId) {
    await found.boat.remove(found.machine.externalId);
  }
  markBoatStopped(deps.db, row.machineId);
  deps.db.delete(project).where(eq(project.id, row.id)).run();
  deps.db.delete(machine).where(eq(machine.id, row.machineId)).run();
  return true;
}
