import { and, asc, eq, lt, lte } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { message, thread } from "../db/schema.ts";

type Row = typeof message.$inferSelect;

/**
 * What a thread continues: the conversation it comes from, up to its origin
 * message (without it for a fork), oldest first (D-056).
 */
export function inheritedMessages(db: Database, threadId: string): Row[] {
  const parts: Row[][] = [];
  let current = db.select().from(thread).where(eq(thread.id, threadId)).get();
  while (current?.parentThreadId && current.parentMessageId) {
    const { parentThreadId, parentMessageId, forked } = current;
    const upTo = forked ? lt : lte;
    parts.unshift(
      db
        .select()
        .from(message)
        .where(
          and(
            eq(message.threadId, parentThreadId),
            upTo(message.id, parentMessageId),
          ),
        )
        .orderBy(asc(message.id))
        .all(),
    );
    current = db
      .select()
      .from(thread)
      .where(eq(thread.id, parentThreadId))
      .get();
  }
  return parts.flat();
}

/** Everything an agent reads in a thread: what it continues, then its own. */
export function contextMessages(db: Database, threadId: string): Row[] {
  const own = db
    .select()
    .from(message)
    .where(eq(message.threadId, threadId))
    .orderBy(asc(message.id))
    .all();
  return [...inheritedMessages(db, threadId), ...own];
}
