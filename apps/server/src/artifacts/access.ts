import type { ArtifactSummary } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { member } from "../db/schema.ts";

function isMember(db: Database, userId: string, workspaceId: string): boolean {
  return (
    db
      .select({ id: member.id })
      .from(member)
      .where(
        and(eq(member.userId, userId), eq(member.workspaceId, workspaceId)),
      )
      .get() !== undefined
  );
}

/** What a viewer may do with an artifact: nothing, look, or also manage it. */
export type Reach = "none" | "view" | "manage";

/**
 * Public: anyone looks. Workspace: its members. Private: the human it was
 * made for, or, without one, the workspace's members. Only members manage.
 */
export function reachOf(
  db: Database,
  found: ArtifactSummary,
  userId: string | undefined,
): Reach {
  const inside =
    userId !== undefined && isMember(db, userId, found.workspaceId);
  const owned =
    found.visibility !== "private" ||
    found.ownerUserId === null ||
    found.ownerUserId === userId;
  if (inside && owned) return "manage";
  return found.visibility === "public" ? "view" : "none";
}

/**
 * An agent reaches the artifacts of its workspace that are not private, and
 * a private one only from the conversation it was born in (D-121).
 */
export function agentReaches(
  found: ArtifactSummary,
  where: { workspaceId: string; threadId: string },
): boolean {
  if (found.workspaceId !== where.workspaceId) return false;
  return found.visibility !== "private" || found.threadId === where.threadId;
}
