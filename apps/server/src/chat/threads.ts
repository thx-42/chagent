import type { CreateThread, Message, Thread } from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import { requireMember } from "../api/session.ts";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import {
  channel,
  event,
  type member,
  message,
  readMarker,
  thread,
} from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { readCard } from "./card.ts";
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

export function createThread(
  db: Database,
  userId: string,
  channelId: string,
  input: CreateThread,
): Thread {
  const room = db.select().from(channel).where(eq(channel.id, channelId)).get();
  if (!room) {
    throw new AppError("NOT_FOUND", "Salon introuvable.");
  }
  const membership = requireMember(db, userId, room.workspaceId);
  const id = newId();
  const createdAt = new Date();
  db.transaction((tx) => {
    tx.insert(thread)
      .values({
        id,
        channelId,
        title: input.title,
        createdByMemberId: membership.id,
        createdAt,
      })
      .run();
    tx.insert(event)
      .values({
        workspaceId: room.workspaceId,
        type: "thread.created",
        payloadJson: { threadId: id, channelId },
        createdAt,
      })
      .run();
  });
  return { id, title: input.title, createdAt: createdAt.toISOString() };
}

export function listMessages(
  db: Database,
  userId: string,
  threadId: string,
): Message[] {
  threadMember(db, userId, threadId);
  return db
    .select()
    .from(message)
    .where(eq(message.threadId, threadId))
    .orderBy(asc(message.id))
    .all()
    .map((row) => ({
      id: row.id,
      authorMemberId: row.authorMemberId,
      bodyMd: row.bodyMd,
      runId: row.runId,
      card: readCard(row.card),
      mentions: readMentions(row.mentions),
      createdAt: row.createdAt.toISOString(),
    }));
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
