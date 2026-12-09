import { and, eq, inArray } from "drizzle-orm";
import { requireMember } from "../api/session.ts";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { channel, project, thread } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { projectOf } from "../projects/project-store.ts";

/** The conversation of the project, if it was ever opened. */
function existing(db: Database, projectId: string): string | undefined {
  return db
    .select({ id: thread.id })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(and(eq(channel.projectId, projectId), eq(thread.isMain, true)))
    .get()?.id;
}

/**
 * The project's conversation (D-141): a room of its own, out of the rooms
 * lists, opened the first time someone reads it. Every human of the workspace
 * is in it; an agent only with a right on the project (chat/access.ts).
 */
export function openProjectThread(
  db: Database,
  input: { userId: string; workspaceId: string; projectId: string },
): string {
  const reader = requireMember(db, input.userId, input.workspaceId);
  const found = projectOf(db, input.workspaceId, input.projectId);
  return db.transaction(() => {
    const opened = existing(db, found.id);
    if (opened !== undefined) return opened;
    const channelId = newId();
    db.insert(channel)
      .values({
        id: channelId,
        workspaceId: found.workspaceId,
        kind: "room",
        name: found.name,
        projectId: found.id,
      })
      .run();
    const threadId = newId();
    db.insert(thread)
      .values({
        id: threadId,
        channelId,
        title: found.name,
        isMain: true,
        createdByMemberId: reader.id,
        createdAt: new Date(),
      })
      .run();
    return threadId;
  });
}

/** The project whose conversation the thread is in, if it is one. */
export function threadProject(db: Database, threadId: string) {
  return db
    .select({ project })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .innerJoin(project, eq(project.id, channel.projectId))
    .where(eq(thread.id, threadId))
    .get()?.project;
}

/** A human names only projects of the conversation's workspace (D-141). */
export function checkProjects(
  db: Database,
  author: { workspaceId: string },
  ids: readonly string[],
): void {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return;
  const found = db
    .select({ id: project.id })
    .from(project)
    .where(
      and(
        inArray(project.id, wanted),
        eq(project.workspaceId, author.workspaceId),
      ),
    )
    .all();
  if (found.length !== wanted.length) {
    throw new AppError("MENTION_INVALID", "chat:errors.projectMentionInvalid");
  }
}

/** What the # projects of a message tell the agent: which one, and its state. */
export function projectsText(
  where: { db: Database; workspaceId: string },
  ids: readonly string[],
): string[] {
  const locale = workspaceLocale(where.db, where.workspaceId);
  return ids.map((id) => {
    const row = where.db
      .select({ name: project.name, state: project.state })
      .from(project)
      .where(
        and(eq(project.id, id), eq(project.workspaceId, where.workspaceId)),
      )
      .get();
    return row
      ? translate(locale, "runs:model.project.mention", row)
      : translate(locale, "runs:model.project.mentionMissing");
  });
}
