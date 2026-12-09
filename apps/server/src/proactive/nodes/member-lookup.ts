import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { handle, member } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";

/** The member of the workspace behind a handle: an agent or a human. */
export function memberByHandle(
  db: Database,
  workspaceId: string,
  name: string,
  kind: "agent" | "human",
) {
  const row = db
    .select({ id: member.id, userId: member.userId, agentId: member.agentId })
    .from(handle)
    .innerJoin(
      member,
      kind === "agent"
        ? eq(member.agentId, handle.agentId)
        : eq(member.userId, handle.userId),
    )
    .where(and(eq(handle.handle, name), eq(member.workspaceId, workspaceId)))
    .get();
  if (!row) {
    throw new AppError("NOT_FOUND", "runs:errors.nodeNoMember", {
      params: { handle: name },
    });
  }
  return row;
}
