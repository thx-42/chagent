import { type Mentions, mentionsSchema } from "@chagent/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { member } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export const noMentions: Mentions = { members: [], files: [], skills: [] };

/** Reads the mentions column, which only this server writes. */
export function readMentions(stored: unknown): Mentions {
  return stored === null ? noMentions : mentionsSchema.parse(stored);
}

/**
 * Checks that every named member belongs to the workspace, and returns the
 * agents among them, in the order they were named: they are woken (D-048).
 */
export function mentionedAgents(
  db: Database,
  workspaceId: string,
  mentions: Mentions,
): string[] {
  const named = [...new Set(mentions.members)];
  if (named.length === 0) return [];
  const rows = db
    .select({ id: member.id, agentId: member.agentId })
    .from(member)
    .where(and(eq(member.workspaceId, workspaceId), inArray(member.id, named)))
    .all();
  if (rows.length !== named.length) {
    throw new AppError(
      "MENTION_INVALID",
      "Un membre mentionné n’est pas dans ce workspace. Choisis-le dans la liste proposée par @.",
    );
  }
  const agents = new Set(
    rows.filter((row) => row.agentId !== null).map((row) => row.id),
  );
  return named.filter((id) => agents.has(id));
}
