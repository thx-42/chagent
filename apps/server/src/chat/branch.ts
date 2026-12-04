import { oneLine, type Thread } from "@chagent/shared";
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
import { allowedIn, threadPlace } from "./access.ts";
import { mentionedAgents, readMentions } from "./mentions.ts";
import { postMessage } from "./post-message.ts";
import { eraseThread } from "./temporary.ts";
import { threadMember } from "./threads.ts";

const titleMax = 60;

/** The message and where it sits, if the user belongs to its workspace. */
function messageFor(db: Database, userId: string, messageId: string) {
  const row = db.select().from(message).where(eq(message.id, messageId)).get();
  if (!row) throw new AppError("NOT_FOUND", "Message introuvable.");
  const member = threadMember(db, userId, row.threadId);
  return { row, member };
}

/** Nothing of a temporary thread may be copied into one that stays. */
function assertKept(db: Database, threadId: string): void {
  if (threadPlace(db, threadId)?.thread.temporary) {
    throw new AppError(
      "FORBIDDEN",
      "Un fil temporaire ne se prolonge pas : il disparaît quand tu le quittes.",
    );
  }
}

function titleOf(body: string): string {
  // No final punctuation: the title is read inside other sentences.
  const line = oneLine(body).replace(/[.…:;,]+$/, "");
  if (line === "") return "Fil";
  return line.length > titleMax ? `${line.slice(0, titleMax - 1)}…` : line;
}

type Origin = { parentMessageId: string; forked: boolean };

/** A new thread in the channel of an existing conversation. */
function insertThread(
  db: Database,
  sourceThreadId: string,
  input: {
    memberId: string;
    title: string;
    origin?: Origin;
    temporary?: boolean;
  },
): Thread {
  const place = db
    .select({ channelId: thread.channelId, workspaceId: channel.workspaceId })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(thread.id, sourceThreadId))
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
        ...(input.origin && {
          parentThreadId: sourceThreadId,
          ...input.origin,
        }),
        createdByMemberId: input.memberId,
        ...(input.temporary && { temporary: true, seenAt: createdAt }),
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

const numbered = /^Nouveau fil (\d{1,9})$/;

/** « Nouveau fil N », after the highest number of the channel. */
function nextTitle(db: Database, threadId: string): string {
  const here = db
    .select({ channelId: thread.channelId })
    .from(thread)
    .where(eq(thread.id, threadId))
    .get();
  const titles = db
    .select({ title: thread.title })
    .from(thread)
    .where(eq(thread.channelId, here?.channelId ?? ""))
    .all();
  const highest = titles.reduce(
    (max, row) => Math.max(max, Number(numbered.exec(row.title)?.[1] ?? 0)),
    0,
  );
  return `Nouveau fil ${highest + 1}`;
}

/** `/new`: an empty thread beside the conversation being read. */
export function newThread(
  db: Database,
  userId: string,
  threadId: string,
  title: string | undefined,
): Thread {
  const member = threadMember(db, userId, threadId);
  return insertThread(db, threadId, {
    memberId: member.id,
    title: title ?? nextTitle(db, threadId),
  });
}

/** An empty thread under a message; nothing runs until someone writes. */
export function openThread(
  db: Database,
  userId: string,
  messageId: string,
): Thread {
  const { row, member } = messageFor(db, userId, messageId);
  assertKept(db, row.threadId);
  return insertThread(db, row.threadId, {
    memberId: member.id,
    title: titleOf(row.bodyMd),
    origin: { parentMessageId: row.id, forked: false },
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
  assertKept(db, row.threadId);
  if (row.authorMemberId !== member.id) {
    throw new AppError(
      "FORBIDDEN",
      "Seuls vos propres messages se modifient ou se forkent.",
    );
  }
  const bodyMd = input.bodyMd ?? row.bodyMd;
  const mentions = readMentions(row.mentions);
  const agents = allowedIn(
    db,
    row.threadId,
    mentionedAgents(db, member.workspaceId, mentions),
  );
  const forked = insertThread(db, row.threadId, {
    memberId: member.id,
    title: titleOf(bodyMd),
    origin: { parentMessageId: row.id, forked: true },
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

/** A thread beside this conversation, erased once its author leaves it. */
export function temporaryThread(
  db: Database,
  userId: string,
  threadId: string,
): Thread {
  const member = threadMember(db, userId, threadId);
  return insertThread(db, threadId, {
    memberId: member.id,
    title: "Fil temporaire",
    temporary: true,
  });
}

/** The reader of a temporary thread is still there. */
export function keepAlive(
  db: Database,
  userId: string,
  threadId: string,
): void {
  threadMember(db, userId, threadId);
  db.update(thread)
    .set({ seenAt: new Date() })
    .where(eq(thread.id, threadId))
    .run();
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
  await eraseThread(db, runs, threadId);
  runs.signals.notify(workspaceId);
}
