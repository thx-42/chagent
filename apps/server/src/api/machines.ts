import { type Machine, machinesSchema } from "@chagent/shared";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import { machine } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { isInstanceAdmin } from "../machines/admin.ts";
import type { SessionEnv } from "./session.ts";

type MachineRow = typeof machine.$inferSelect;

function toMachine(row: MachineRow): Machine {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    state: row.state,
    description: row.description,
    usage: row.usage,
    reservedMemoryBytes: row.reservedMemoryBytes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Instance administration: every machine of this chagent. */
export function machineRoutes(db: Database) {
  return new Hono<SessionEnv>().get("/instance/machines", (context) => {
    if (!isInstanceAdmin(db, context.var.userId)) {
      throw new AppError("INSTANCE_ADMIN_ONLY", "machines:errors.adminOnly");
    }
    const rows = db.select().from(machine).orderBy(machine.createdAt).all();
    return context.json(
      machinesSchema.parse({ machines: rows.map(toMachine) }),
    );
  });
}
