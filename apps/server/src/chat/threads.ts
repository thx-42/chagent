import type { Message, ThreadState } from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import { requireMember } from "../api/session.ts";
import type { Database } from "../db/database.ts";
import {
  channel,
  type member,
  message,
  readMarker,
  thread,
} from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { readCard } from "./card.ts";
import { inheritedMessages } from "./lineage.ts";
import { readMentions } from "./mentions.ts";

function workspaceForThread(db: Database, threadId: string): string {
  const row = db
    .select({ workspaceId: channel.workspaceId })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(thread.id, threadId))
    .get();
  if (!row) {
    throw new AppError("NOT_FOUND", "Fil introuvable.");
  }
  return row.workspaceId;
}

/** The user's membership of a thread's workspace, or NOT_FOUND. */
export function threadMember(
  db: Database,
  userId: string,
  threadId: string,
): typeof member.$inferSelect {
  return requireMember(db, userId, workspaceForThread(db, threadId));
}

function toMessage(row: typeof message.$inferSelect): Message {
  return {
    id: row.id,
    authorMemberId: row.authorMemberId,
    bodyMd: row.bodyMd,
    runId: row.runId,
    card: readCard(row.card),
    ...(row.hidden && { hidden: true }),
    mentions: readMentions(row.mentions),
    createdAt: row.createdAt.toISOString(),
  };
}

/** A thread's messages, who reads them, and the message it was opened under. */
export function listMessages(
  db: Database,
  userId: string,
  threadId: string,
): Pick<ThreadState, "messages" | "selfMemberId" | "origin"> {
  const self = threadMember(db, userId, threadId);
  const messages = db
    .select()
    .from(message)
    .where(eq(message.threadId, threadId))
    .orderBy(asc(message.id))
    .all()
    .map(toMessage);
  const row = db.select().from(thread).where(eq(thread.id, threadId)).get();
  // A fork already holds its origin, rewritten or not.
  const origin =
    row && !row.forked
      ? inheritedMessages(db, threadId).find(
          (entry) => entry.id === row.parentMessageId,
        )
      : undefined;
  return {
    messages,
    selfMemberId: self.id,
    origin: origin ? toMessage(origin) : null,
  };
}

/** Moves the read marker forward, never backwards (ids are increasing v7). */
export function markRead(
  db: Database,
  userId: string,
  threadId: string,
  messageId: string,
): void {
  const membership = threadMember(db, userId, threadId);
  const target = db
    .select({ id: message.id })
    .from(message)
    .where(and(eq(message.id, messageId), eq(message.threadId, threadId)))
    .get();
  if (!target) {
    throw new AppError(
      "NOT_FOUND",
      "Message introuvable dans ce fil. Rafraîchissez la conversation.",
    );
  }

  const existing = db
    .select()
    .from(readMarker)
    .where(
      and(
        eq(readMarker.memberId, membership.id),
        eq(readMarker.threadId, threadId),
      ),
    )
    .get();
  if (!existing) {
    db.insert(readMarker)
      .values({
        memberId: membership.id,
        threadId,
        lastReadMessageId: messageId,
      })
      .run();
    return;
  }
  if (messageId > existing.lastReadMessageId) {
    db.update(readMarker)
      .set({ lastReadMessageId: messageId })
      .where(
        and(
          eq(readMarker.memberId, membership.id),
          eq(readMarker.threadId, threadId),
        ),
      )
      .run();
  }
}
