import type { Thread } from "@chagent/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import {
  channel,
  cliSession,
  event,
  message,
  run,
  thread,
} from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { RunService } from "../runs/service.ts";
import { mentionedAgents, readMentions } from "./mentions.ts";
import { postMessage } from "./post-message.ts";
import { threadMember } from "./threads.ts";

const titleMax = 60;

/** The message and where it sits, if the user belongs to its workspace. */
function messageFor(db: Database, userId: string, messageId: string) {
  const row = db.select().from(message).where(eq(message.id, messageId)).get();
  if (!row) throw new AppError("NOT_FOUND", "Message introuvable.");
  const member = threadMember(db, userId, row.threadId);
  return { row, member };
}

function titleOf(body: string): string {
  // No final punctuation: the title is read inside other sentences.
  const line = body
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.…:;,]+$/, "");
  if (line === "") return "Fil";
  return line.length > titleMax ? `${line.slice(0, titleMax - 1)}…` : line;
}

/** A new thread of the same channel, coming from one message. */
function insertThread(
  db: Database,
  source: typeof message.$inferSelect,
  input: { memberId: string; title: string; forked: boolean },
): Thread {
  const place = db
    .select({ channelId: thread.channelId, workspaceId: channel.workspaceId })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(thread.id, source.threadId))
    .get();
  if (!place) throw new AppError("NOT_FOUND", "Fil introuvable.");
  const id = newId();
  const createdAt = new Date();
  db.transaction((tx) => {
    tx.insert(thread)
      .values({
        id,
        channelId: place.channelId,
        title: input.title,
        parentThreadId: source.threadId,
        parentMessageId: source.id,
        forked: input.forked,
        createdByMemberId: input.memberId,
        createdAt,
      })
      .run();
    tx.insert(event)
      .values({
        workspaceId: place.workspaceId,
        type: "thread.created",
        payloadJson: { threadId: id, channelId: place.channelId },
        createdAt,
      })
      .run();
  });
  return { id, title: input.title, createdAt: createdAt.toISOString() };
}

/** An empty thread under a message; nothing runs until someone writes. */
export function openThread(
  db: Database,
  userId: string,
  messageId: string,
): Thread {
  const { row, member } = messageFor(db, userId, messageId);
  return insertThread(db, row, {
    memberId: member.id,
    title: titleOf(row.bodyMd),
    forked: false,
  });
}

/**
 * One's own message, as it was or rewritten, asked again in a new thread:
 * the original conversation stays untouched.
 */
export function forkMessage(
  db: Database,
  runs: RunService,
  input: { userId: string; messageId: string; bodyMd: string | undefined },
): Thread {
  const { row, member } = messageFor(db, input.userId, input.messageId);
  if (row.authorMemberId !== member.id) {
    throw new AppError(
      "FORBIDDEN",
      "Seuls vos propres messages se modifient ou se forkent.",
    );
  }
  const bodyMd = input.bodyMd ?? row.bodyMd;
  const mentions = readMentions(row.mentions);
  const agents = mentionedAgents(db, member.workspaceId, mentions);
  const forked = insertThread(db, row, {
    memberId: member.id,
    title: titleOf(bodyMd),
    forked: true,
  });
  const posted = postMessage(db, {
    threadId: forked.id,
    authorMemberId: member.id,
    bodyMd,
    mentions,
  });
  runs.signals.notify(member.workspaceId);
  runs.respond(
    forked.id,
    { messageId: posted.id, bodyMd, userId: input.userId },
    agents,
  );
  return forked;
}

/** Stops the replies still open among these runs. */
async function stopRuns(
  db: Database,
  runs: RunService,
  where: ReturnType<typeof eq>,
): Promise<void> {
  const open = db
    .select({ id: run.id })
    .from(run)
    .where(and(where, inArray(run.status, ["running", "waiting"])))
    .all();
  for (const entry of open) await runs.cancel(entry.id);
}

/**
 * Removes one message. The CLI sessions of its conversation are forgotten, so
 * that no agent goes on remembering it.
 */
export async function deleteMessage(
  db: Database,
  runs: RunService,
  userId: string,
  messageId: string,
): Promise<void> {
  const { row, member } = messageFor(db, userId, messageId);
  // A reply still open on this message would wait for it forever.
  if (row.runId) await stopRuns(db, runs, eq(run.id, row.runId));
  db.transaction((tx) => {
    tx.delete(message).where(eq(message.id, messageId)).run();
    tx.delete(cliSession).where(eq(cliSession.threadId, row.threadId)).run();
    tx.insert(event)
      .values({
        workspaceId: member.workspaceId,
        type: "message.deleted",
        payloadJson: { messageId, threadId: row.threadId },
        createdAt: new Date(),
      })
      .run();
  });
  runs.signals.notify(member.workspaceId);
}

/** A thread of a channel, never the channel's own conversation. */
function subThread(db: Database, userId: string, threadId: string) {
  const member = threadMember(db, userId, threadId);
  const row = db.select().from(thread).where(eq(thread.id, threadId)).get();
  if (!row || row.isMain) throw new AppError("NOT_FOUND", "Fil introuvable.");
  return { row, workspaceId: member.workspaceId };
}

export function renameThread(
  db: Database,
  runs: RunService,
  input: { userId: string; threadId: string; title: string },
): void {
  const { workspaceId } = subThread(db, input.userId, input.threadId);
  db.update(thread)
    .set({ title: input.title })
    .where(eq(thread.id, input.threadId))
    .run();
  runs.signals.notify(workspaceId);
}

export async function deleteThread(
  db: Database,
  runs: RunService,
  userId: string,
  threadId: string,
): Promise<void> {
  const { workspaceId } = subThread(db, userId, threadId);
  await stopRuns(db, runs, eq(run.threadId, threadId));
  db.delete(thread).where(eq(thread.id, threadId)).run();
  runs.signals.notify(workspaceId);
}
