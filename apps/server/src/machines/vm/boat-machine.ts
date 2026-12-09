import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { newId } from "../../db/id.ts";
import { machine, vmAccount } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import type { VmAccountRow } from "./accounts.ts";
import { type BoatSize, boatSizes } from "./boat.ts";
import { closeRun, openRun } from "./vm-hours.ts";

export type MachineRow = typeof machine.$inferSelect;

/** The SSH user of every boat sandbox (docs.boat.dev/ssh-access). */
export const boatUsername = "user";

/**
 * A project's own VM at a boat.dev account (D-149): an SSH machine tied to
 * the account, or undefined for any other machine.
 */
export function boatMachineOf(
  db: Database,
  machineId: string,
): { machine: MachineRow; account: VmAccountRow } | undefined {
  const found = db
    .select()
    .from(machine)
    .innerJoin(vmAccount, eq(machine.vmAccountId, vmAccount.id))
    .where(and(eq(machine.id, machineId), eq(vmAccount.kind, "boat")))
    .get();
  return found && { machine: found.machine, account: found.vm_account };
}

/**
 * The machine of a new project on boat: kept from the start, so the
 * project always has one, but without a sandbox until it first starts.
 * The whole VM is the project's: nothing is set aside for chagent.
 */
export function createBoatMachine(
  db: Database,
  input: {
    workspaceId: string;
    name: string;
    vm: { accountId: string; keyRef: string };
  },
): string {
  const account = db
    .select()
    .from(vmAccount)
    .where(
      and(
        eq(vmAccount.id, input.vm.accountId),
        eq(vmAccount.workspaceId, input.workspaceId),
      ),
    )
    .get();
  if (!account) {
    throw new AppError(
      "VM_ACCOUNT_NOT_FOUND",
      "machines:errors.vmAccountNotFound",
    );
  }
  if (account.kind !== "boat") {
    throw new AppError(
      "VM_PROVIDER_UNSUPPORTED",
      "machines:errors.vmProviderUnsupported",
    );
  }
  const now = new Date();
  const id = newId();
  db.insert(machine)
    .values({
      id,
      name: input.name,
      kind: "ssh",
      state: "offline",
      username: boatUsername,
      keyRef: input.vm.keyRef,
      workspaceId: input.workspaceId,
      vmAccountId: account.id,
      reservedMemoryBytes: 0,
      updatedAt: now,
      createdAt: now,
    })
    .run();
  return id;
}

/** Where the sandbox answers now and the host key its API vouched for. */
export function saveBoatAddress(
  db: Database,
  machineId: string,
  ssh: { host: string; port: number; fingerprint: string },
): void {
  db.update(machine)
    .set({
      host: ssh.host,
      port: ssh.port,
      hostKeyFingerprint: ssh.fingerprint,
      state: "offline",
      updatedAt: new Date(),
    })
    .where(eq(machine.id, machineId))
    .run();
}

/**
 * A stopped sandbox: offline, and its spawner token is void, so no tunnel
 * is opened to it at the next start of chagent. A resume installs anew.
 */
export function markBoatStopped(db: Database, machineId: string): void {
  db.update(machine)
    .set({ state: "offline", spawnerTokenHash: null, updatedAt: new Date() })
    .where(eq(machine.id, machineId))
    .run();
  closeRun(db, machineId, new Date());
}

/** The sandbox bills from now, at its size's price from boat's table (D-138). */
export function markBoatRunning(
  db: Database,
  machineId: string,
  size: BoatSize,
): void {
  const found = boatSizes().find((entry) => entry.id === size);
  db.update(machine)
    .set({
      size,
      hourlyPrice: found?.prices[0]?.hourly ?? null,
      currency: found?.currency ?? null,
      updatedAt: new Date(),
    })
    .where(eq(machine.id, machineId))
    .run();
  openRun(db, machineId, new Date());
}

export function saveSandboxId(
  db: Database,
  machineId: string,
  externalId: string,
): void {
  db.update(machine)
    .set({ externalId, updatedAt: new Date() })
    .where(eq(machine.id, machineId))
    .run();
}
