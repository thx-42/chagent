import {
  type ComputerList,
  computerControlSchema,
  computerNameSchema,
} from "@chagent/shared";
import { asc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { addComputer } from "../computers/rows.ts";
import type { Computers } from "../computers/service.ts";
import { agentRights } from "../computers/set-rights.ts";
import type { Database } from "../db/database.ts";
import { computer, member } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { controlComputer, requireComputers } from "./computer.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

export function workspaceComputerIds(
  db: Database,
  workspaceId: string,
): string[] {
  return workspaceComputers(db, workspaceId).map((row) => row.id);
}

export function workspaceComputers(db: Database, workspaceId: string) {
  return db
    .select()
    .from(computer)
    .where(eq(computer.workspaceId, workspaceId))
    .orderBy(asc(computer.createdAt), asc(computer.id))
    .all();
}

/** member id → agent id, for the agents named. */
function agentIds(db: Database, memberIds: string[]): Map<string, string> {
  if (memberIds.length === 0) return new Map();
  const rows = db
    .select({ id: member.id, agentId: member.agentId })
    .from(member)
    .where(inArray(member.id, memberIds))
    .all();
  return new Map(
    rows.flatMap((row) => (row.agentId ? [[row.id, row.agentId]] : [])),
  );
}

export async function listComputers(
  db: Database,
  computers: Computers | undefined,
  workspaceId: string,
): Promise<ComputerList> {
  if (!computers) return { available: false, computers: [], waiting: [] };
  const rows = workspaceComputers(db, workspaceId);
  const rights = await agentRights(
    db,
    workspaceId,
    rows.map((row) => row.id),
  );
  const { leases } = computers;
  const holders = rows.map((row) => leases.holderOf(workspaceId, row.id));
  const line = leases.lineOf(workspaceId);
  const names = agentIds(db, [
    ...holders.filter((id) => id !== undefined),
    ...line,
  ]);
  return {
    available: true,
    computers: rows.map((row, index) => {
      const holder = holders[index];
      return {
        id: row.id,
        name: row.name,
        number: index + 1,
        state: computers.stateOf(row.id),
        holderAgentId:
          holder === undefined ? null : (names.get(holder) ?? null),
        takenOver: computers.takenOver(row.id),
        lastUsedAt: row.lastUsedAt.getTime(),
        agentIds: rights.flatMap((right) =>
          right.allowed.includes(row.id) ? [right.agentId] : [],
        ),
      };
    }),
    waiting: line.flatMap((id) => names.get(id) ?? []),
  };
}

/** The computer, if it belongs to a workspace the user is in. */
function computerFor(db: Database, userId: string, computerId: string) {
  const row = db
    .select()
    .from(computer)
    .where(eq(computer.id, computerId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "computers:errors.notFound");
  requireMember(db, userId, row.workspaceId);
  return row;
}

/** The workspace's computers, shared by its agents in turn. */
export function workspaceComputerRoutes(
  db: Database,
  computers: Computers | undefined,
) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/computers", async (context) => {
      const workspaceId = context.req.param("ws");
      requireMember(db, context.var.userId, workspaceId);
      return context.json(await listComputers(db, computers, workspaceId));
    })
    .post(
      "/workspaces/:ws/computers",
      jsonBody(computerNameSchema),
      async (context) => {
        const workspaceId = context.req.param("ws");
        requireMember(db, context.var.userId, workspaceId);
        const service = requireComputers(computers);
        addComputer(db, workspaceId, context.req.valid("json").name);
        service.added(workspaceId);
        return context.json(
          await listComputers(db, computers, workspaceId),
          201,
        );
      },
    )
    .patch("/computers/:id", jsonBody(computerNameSchema), async (context) => {
      const row = computerFor(db, context.var.userId, context.req.param("id"));
      db.update(computer)
        .set({ name: context.req.valid("json").name })
        .where(eq(computer.id, row.id))
        .run();
      return context.json(await listComputers(db, computers, row.workspaceId));
    })
    .delete("/computers/:id", async (context) => {
      const row = computerFor(db, context.var.userId, context.req.param("id"));
      await requireComputers(computers).remove(row.workspaceId, row.id);
      return context.json(await listComputers(db, computers, row.workspaceId));
    })
    .post(
      "/computers/:id/control",
      jsonBody(computerControlSchema),
      async (context) => {
        const row = computerFor(
          db,
          context.var.userId,
          context.req.param("id"),
        );
        const { action } = context.req.valid("json");
        await controlComputer(requireComputers(computers), row.id, action);
        return context.json(
          await listComputers(db, computers, row.workspaceId),
        );
      },
    );
}

export { computerFor };
