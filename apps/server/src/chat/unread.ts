import { and, count, countDistinct, eq, gt, isNull, ne } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { channelMute, message, readMarker, run } from "../db/schema.ts";

/**
 * What a member has not read in a thread (D-130): each message that did not
 * come from a run, and each run that finished, however many messages it
 * posted on the way. A run still working counts for nothing yet.
 */
export function unreadCount(
  db: Database,
  threadId: string,
  memberId: string,
): number {
  const marker = db
    .select({ id: readMarker.lastReadMessageId })
    .from(readMarker)
    .where(
      and(eq(readMarker.memberId, memberId), eq(readMarker.threadId, threadId)),
    )
    .get();
  const fresh = and(
    eq(message.threadId, threadId),
    eq(message.hidden, false),
    ne(message.authorMemberId, memberId),
    marker ? gt(message.id, marker.id) : undefined,
  );
  const loose =
    db
      .select({ value: count() })
      .from(message)
      .where(and(fresh, isNull(message.runId)))
      .get()?.value ?? 0;
  const runs =
    db
      .select({ value: countDistinct(message.runId) })
      .from(message)
      .innerJoin(run, eq(run.id, message.runId))
      .where(and(fresh, ne(run.status, "running")))
      .get()?.value ?? 0;
  return loose + runs;
}

export function isMuted(
  db: Database,
  channelId: string,
  memberId: string,
): boolean {
  return (
    db
      .select({ id: channelMute.channelId })
      .from(channelMute)
      .where(
        and(
          eq(channelMute.channelId, channelId),
          eq(channelMute.memberId, memberId),
        ),
      )
      .get() !== undefined
  );
}

/** Silences or wakes a conversation for one member. */
export function setMuted(
  db: Database,
  channelId: string,
  memberId: string,
  muted: boolean,
): void {
  if (muted) {
    db.insert(channelMute)
      .values({ channelId, memberId })
      .onConflictDoNothing()
      .run();
    return;
  }
  db.delete(channelMute)
    .where(
      and(
        eq(channelMute.channelId, channelId),
        eq(channelMute.memberId, memberId),
      ),
    )
    .run();
}
