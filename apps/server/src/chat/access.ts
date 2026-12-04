import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { channel, channelMember, thread, type upload } from "../db/schema.ts";

type Channel = typeof channel.$inferSelect;
type Thread = typeof thread.$inferSelect;

/** Whether a member, human or agent, may be in this channel (D-061). */
export function inChannel(
  db: Database,
  room: Channel,
  memberId: string,
): boolean {
  if (room.kind === "dm") {
    return [room.dmMemberId, room.principalAgentMemberId].includes(memberId);
  }
  if (!room.restricted) return true;
  const row = db
    .select({ id: channelMember.memberId })
    .from(channelMember)
    .where(
      and(
        eq(channelMember.channelId, room.id),
        eq(channelMember.memberId, memberId),
      ),
    )
    .get();
  return row !== undefined;
}

/** A temporary thread is only its author's; anyone else must be in the room. */
export function readsThread(
  db: Database,
  place: { channel: Channel; thread: Thread },
  memberId: string,
): boolean {
  const { temporary, createdByMemberId } = place.thread;
  if (temporary && createdByMemberId !== memberId) return false;
  return inChannel(db, place.channel, memberId);
}

export function threadPlace(db: Database, threadId: string) {
  return db
    .select({ channel, thread })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(thread.id, threadId))
    .get();
}

/** Of these members, those who may be in the thread's channel. */
export function allowedIn(
  db: Database,
  threadId: string,
  memberIds: string[],
): string[] {
  const place = threadPlace(db, threadId);
  if (!place) return [];
  return memberIds.filter((id) => inChannel(db, place.channel, id));
}

/** A file follows the conversation it was sent in, while that one exists. */
export function readsFile(
  db: Database,
  row: Pick<typeof upload.$inferSelect, "threadId">,
  memberId: string,
): boolean {
  if (row.threadId === null) return true;
  const place = threadPlace(db, row.threadId);
  return place !== undefined && readsThread(db, place, memberId);
}
