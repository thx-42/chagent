import { eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../../db/database.ts";
import { machine, project, vmAccount } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import type { createVault } from "../../vault/vault.ts";
import type { MachineInstallDeps } from "../install-on-machine.ts";
import { providerOf, type VmAccountRow } from "./accounts.ts";
import { hostKeySecret } from "./create-machine.ts";
import { closeRun } from "./vm-hours.ts";

export type RemoveMachineDeps = {
  db: Database;
  vault: ReturnType<typeof createVault>;
  logger?: Logger | undefined;
  install: MachineInstallDeps;
};

type MachineRow = typeof machine.$inferSelect;

/** Refuses "this server", and any machine a project (even archived) still uses. */
function removable(db: Database, machineId: string) {
  const found = db
    .select({ machine, account: vmAccount })
    .from(machine)
    .leftJoin(vmAccount, eq(machine.vmAccountId, vmAccount.id))
    .where(eq(machine.id, machineId))
    .get();
  if (!found) {
    throw new AppError("MACHINE_NOT_FOUND", "projects:errors.noMachine");
  }
  if (found.machine.kind === "local") {
    throw new AppError("MACHINE_LOCAL", "machines:errors.localMachine");
  }
  const names = db
    .select({ name: project.name })
    .from(project)
    .where(eq(project.machineId, machineId))
    .all()
    .map((entry) => entry.name);
  if (names.length > 0) {
    throw new AppError("MACHINE_IN_USE", "machines:errors.machineInUse", {
      params: { projects: names.join(", ") },
    });
  }
  return found;
}

/** A server or an image already gone at the provider is not an error here. */
function goneAlready(error: unknown): boolean {
  return (
    error instanceof AppError &&
    error.code === "VM_PROVIDER_FAILED" &&
    error.params.status === 404
  );
}

/** Deletes the rented server (or its image, asleep): it stops billing. */
async function removeAtProvider(
  deps: RemoveMachineDeps,
  row: MachineRow,
  account: VmAccountRow,
  userId: string,
): Promise<void> {
  const provider = providerOf(
    { ...deps, options: deps.install.vm },
    account,
    userId,
  );
  const calls: [string, () => Promise<void>][] = [];
  if (row.externalId) {
    const externalId = row.externalId;
    calls.push(["server", () => provider.remove(externalId)]);
  }
  if (row.imageId) {
    const imageId = row.imageId;
    calls.push(["image", () => provider.removeImage(imageId)]);
  }
  for (const [what, call] of calls) {
    try {
      await call();
    } catch (error) {
      if (!goneAlready(error)) throw error;
      deps.logger?.warn(
        { machineId: row.id, what },
        "Already gone at the provider: removing the machine anyway",
      );
    }
    if (what === "server") closeRun(deps.db, row.id, new Date());
  }
}

/**
 * Removes a machine (the administrator): offline at once (tunnel closed,
 * spawner token erased), then a provider's server and image are deleted,
 * its stretch of running closed and its host key dropped, then the row.
 * A failing provider call keeps the machine, offline, to retry.
 */
export async function removeMachine(
  deps: RemoveMachineDeps,
  machineId: string,
  userId: string,
): Promise<void> {
  const { machine: row, account } = removable(deps.db, machineId);
  await deps.install.tunnels?.forget?.(machineId);
  deps.db
    .update(machine)
    .set({ state: "offline", spawnerTokenHash: null, updatedAt: new Date() })
    .where(eq(machine.id, machineId))
    .run();
  if (account && account.kind !== "boat") {
    await removeAtProvider(deps, row, account, userId);
  }
  closeRun(deps.db, machineId, new Date());
  if (row.workspaceId) {
    deps.vault.remove(row.workspaceId, hostKeySecret(machineId));
  }
  deps.db.delete(machine).where(eq(machine.id, machineId)).run();
  deps.logger?.info({ machineId }, "Machine removed");
}
