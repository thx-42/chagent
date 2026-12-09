import type { CardSession } from "@chagent/shared";
import { desc, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { project, projectSession, thread } from "../db/schema.ts";

/** The sessions opened from each card, newest first (D-179). */
export function sessionsOfCards(
  db: Database,
  cardIds: string[],
): Map<string, CardSession[]> {
  const found = new Map<string, CardSession[]>();
  const rows = db
    .select({
      cardId: projectSession.cardId,
      id: projectSession.id,
      projectId: projectSession.projectId,
      projectName: project.name,
      title: thread.title,
      state: projectSession.state,
      branch: projectSession.branch,
    })
    .from(projectSession)
    .innerJoin(project, eq(project.id, projectSession.projectId))
    .innerJoin(thread, eq(thread.id, projectSession.threadId))
    .where(inArray(projectSession.cardId, cardIds))
    .orderBy(desc(projectSession.createdAt), desc(projectSession.id))
    .all();
  for (const { cardId, ...session } of rows) {
    if (cardId === null) continue;
    const list = found.get(cardId) ?? [];
    list.push(session);
    found.set(cardId, list);
  }
  return found;
}
