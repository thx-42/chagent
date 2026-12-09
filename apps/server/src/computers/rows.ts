import { asc, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { computer, member } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export function computerIds(db: Database, workspaceId: string): string[] {
  return db
    .select({ id: computer.id })
    .from(computer)
    .where(eq(computer.workspaceId, workspaceId))
    .orderBy(asc(computer.createdAt), asc(computer.id))
    .all()
    .map((row) => row.id);
}

export function workspaceOf(db: Database, agentMemberId: string): string {
  const owner = db
    .select({ workspaceId: member.workspaceId })
    .from(member)
    .where(eq(member.id, agentMemberId))
    .get();
  if (!owner) throw new AppError("NOT_FOUND", "agents:errors.agentNotFound");
  return owner.workspaceId;
}

/** Adds a computer to the workspace. */
export function addComputer(
  db: Database,
  workspaceId: string,
  name: string | null = null,
): string {
  const id = newId();
  const now = new Date();
  db.insert(computer)
    .values({ id, workspaceId, name, lastUsedAt: now, createdAt: now })
    .run();
  return id;
}
