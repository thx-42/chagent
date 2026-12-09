import {
  createVmAccountSchema,
  createVmMachineSchema,
  updateVmAccountSchema,
  vmAccountSchema,
  vmAccountsSchema,
  vmMachineCreatedSchema,
  vmSizesSchema,
  vmUsageSchema,
} from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { machine, vmAccount } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { MachineInstallDeps } from "../machines/install-on-machine.ts";
import {
  providerOf,
  toVmAccount,
  type VmAccountRow,
} from "../machines/vm/accounts.ts";
import { boatSizes } from "../machines/vm/boat.ts";
import { createVmMachine } from "../machines/vm/create-machine.ts";
import { vmUsageOf } from "../machines/vm/vm-hours.ts";
import type { createVault } from "../vault/vault.ts";
import { requireAdmin, toMachine } from "./machines.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type Vault = ReturnType<typeof createVault>;

/** Provider accounts are managed by the workspace's owners only. */
function requireOwner(db: Database, context: Context<SessionEnv>): string {
  const workspaceId = context.req.param("ws");
  if (!workspaceId) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const found = requireMember(db, context.var.userId, workspaceId);
  if (found.role !== "owner") {
    throw new AppError("FORBIDDEN", "machines:errors.vmAccountOwnersOnly");
  }
  return workspaceId;
}

/** An account of this workspace; another workspace's is just not found. */
function accountIn(
  db: Database,
  workspaceId: string,
  id: string | undefined,
): VmAccountRow {
  const row = db
    .select()
    .from(vmAccount)
    .where(
      and(eq(vmAccount.id, id ?? ""), eq(vmAccount.workspaceId, workspaceId)),
    )
    .get();
  if (!row) {
    throw new AppError(
      "VM_ACCOUNT_NOT_FOUND",
      "machines:errors.vmAccountNotFound",
    );
  }
  return row;
}

function accountKind(db: Database, id: string): VmAccountRow["kind"] | null {
  const row = db
    .select({ kind: vmAccount.kind })
    .from(vmAccount)
    .where(eq(vmAccount.id, id))
    .get();
  return row?.kind ?? null;
}

/** A workspace's accounts at VM providers (D-149). */
export function vmAccountRoutes(
  db: Database,
  vault: Vault,
  install?: MachineInstallDeps,
) {
  const base = "/workspaces/:ws/vm-accounts";
  return new Hono<SessionEnv>()
    .get(base, (context) => {
      const workspaceId = requireOwner(db, context);
      const rows = db
        .select()
        .from(vmAccount)
        .where(eq(vmAccount.workspaceId, workspaceId))
        .orderBy(asc(vmAccount.createdAt))
        .all();
      return context.json(
        vmAccountsSchema.parse({ accounts: rows.map(toVmAccount) }),
      );
    })
    .post(base, jsonBody(createVmAccountSchema), (context) => {
      const workspaceId = requireOwner(db, context);
      const input = context.req.valid("json");
      const row = db
        .insert(vmAccount)
        .values({ id: newId(), workspaceId, ...input, createdAt: new Date() })
        .returning()
        .get();
      return context.json(vmAccountSchema.parse(toVmAccount(row)), 201);
    })
    .patch(`${base}/:id`, jsonBody(updateVmAccountSchema), (context) => {
      const workspaceId = requireOwner(db, context);
      const row = accountIn(db, workspaceId, context.req.param("id"));
      const updated = db
        .update(vmAccount)
        .set(context.req.valid("json"))
        .where(eq(vmAccount.id, row.id))
        .returning()
        .get();
      return context.json(vmAccountSchema.parse(toVmAccount(updated ?? row)));
    })
    .delete(`${base}/:id`, (context) => {
      const workspaceId = requireOwner(db, context);
      const row = accountIn(db, workspaceId, context.req.param("id"));
      const used = db
        .select({ id: machine.id })
        .from(machine)
        .where(eq(machine.vmAccountId, row.id))
        .get();
      if (used) {
        throw new AppError(
          "VM_ACCOUNT_IN_USE",
          "machines:errors.vmAccountInUse",
        );
      }
      db.delete(vmAccount).where(eq(vmAccount.id, row.id)).run();
      return context.body(null, 204);
    })
    .get(`${base}/:id/sizes`, async (context) => {
      const workspaceId = requireOwner(db, context);
      const row = accountIn(db, workspaceId, context.req.param("id"));
      // boat's API does not list its sizes: they come from its docs (D-149).
      const sizes =
        row.kind === "boat"
          ? boatSizes()
          : await providerOf(
              { db, vault, options: install?.vm },
              row,
              context.var.userId,
            ).sizes();
      return context.json(vmSizesSchema.parse({ sizes }));
    });
}

/** A workspace's provider hours of a month (D-138): any member reads them. */
export function vmUsageRoutes(db: Database) {
  return new Hono<SessionEnv>().get("/workspaces/:ws/vm-usage", (context) => {
    const workspaceId = context.req.param("ws");
    requireMember(db, context.var.userId, workspaceId);
    // `month` is "YYYY-MM", now by default.
    const month = context.req.query("month");
    return context.json(
      vmUsageSchema.parse(vmUsageOf(db, workspaceId, new Date(), month)),
    );
  });
}

/** The administrator creates a server at a provider: it becomes an SSH machine. */
export function vmMachineRoutes(
  db: Database,
  vault: Vault,
  logger?: Logger,
  install?: MachineInstallDeps,
) {
  return new Hono<SessionEnv>().post(
    "/instance/machines/vm",
    jsonBody(createVmMachineSchema),
    async (context) => {
      requireAdmin(db, context.var.userId);
      const input = context.req.valid("json");
      const { machineId, steps } = await createVmMachine(
        { db, vault, logger, install: install ?? {} },
        input,
        context.var.userId,
      );
      const kind = accountKind(db, input.accountId);
      const row = db
        .select()
        .from(machine)
        .where(eq(machine.id, machineId))
        .get();
      if (!row)
        throw new AppError("MACHINE_NOT_FOUND", "projects:errors.noMachine");
      return context.json(
        vmMachineCreatedSchema.parse({ machine: toMachine(row, kind), steps }),
        201,
      );
    },
  );
}
