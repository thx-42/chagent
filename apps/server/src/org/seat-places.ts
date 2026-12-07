import { and, eq, isNull, or } from "drizzle-orm";
import type { Logger } from "pino";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import type { Database } from "../db/database.ts";
import { agent, handle, member, orgPlace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { setPlace } from "./org-store.ts";

/** The member a handle names in one workspace. */
function memberNamed(db: Database, workspaceId: string, name: string) {
  return db
    .select({ id: member.id })
    .from(handle)
    .innerJoin(
      member,
      or(eq(member.agentId, handle.agentId), eq(member.userId, handle.userId)),
    )
    .where(and(eq(handle.handle, name), eq(member.workspaceId, workspaceId)))
    .get()?.id;
}

/**
 * Moves each `reports_to` still written in an agent's file to its seat at
 * home, then takes it out of the file: once, at start-up (D-131).
 */
export async function moveReportsToSeats(
  db: Database,
  logger: Logger,
): Promise<void> {
  const rows = db
    .select({
      seat: member.id,
      filePath: agent.filePath,
      ws: agent.workspaceId,
    })
    .from(agent)
    .innerJoin(
      member,
      and(
        eq(member.agentId, agent.id),
        eq(member.workspaceId, agent.workspaceId),
      ),
    )
    .where(isNull(agent.retiredAt))
    .all();
  for (const row of rows) {
    const file = await readAgentFile(row.filePath);
    const { reportsTo, ...header } = file.header;
    if (!reportsTo) continue;
    const boss = memberNamed(db, row.ws, reportsTo);
    const placed = db
      .select({ id: orgPlace.memberId })
      .from(orgPlace)
      .where(eq(orgPlace.memberId, row.seat))
      .get();
    if (boss && !placed) {
      try {
        setPlace(db, row.ws, row.seat, { reportsTo: boss, groupId: null });
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        logger.warn({ err: error, seat: row.seat }, "Chief not kept");
      }
    }
    await writeAgentFile(row.filePath, { ...file, header });
  }
}
