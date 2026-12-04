import { type Run, runUsageSchema, type ThreadState } from "@chagent/shared";
import { asc, eq } from "drizzle-orm";
import { listMessages } from "../chat/threads.ts";
import type { Database } from "../db/database.ts";
import { run } from "../db/schema.ts";
import { lastSeq, runText } from "./journal.ts";
import { threadContext } from "./prompt.ts";
import { threadToolCalls } from "./tool-calls.ts";

function threadRuns(db: Database, threadId: string): Run[] {
  return db
    .select()
    .from(run)
    .where(eq(run.threadId, threadId))
    .orderBy(asc(run.id))
    .all()
    .map((row) => ({
      id: row.id,
      agentMemberId: row.agentMemberId,
      status: row.status,
      model: row.model,
      error: row.error,
      usage: row.usageJson ? runUsageSchema.parse(row.usageJson) : null,
      startedAt: row.startedAt.toISOString(),
      // What is already in messages is not shown twice.
      text:
        row.status === "running"
          ? runText(db, row.id).slice(row.postedChars)
          : "",
    }));
}

/**
 * Everything a reload needs. It is read synchronously, so the cursor matches
 * the messages and partial texts exactly.
 */
export function threadState(
  db: Database,
  userId: string,
  threadId: string,
): ThreadState {
  const messages = listMessages(db, userId, threadId);
  return {
    messages,
    runs: threadRuns(db, threadId),
    toolCalls: threadToolCalls(db, threadId),
    cursor: lastSeq(db, threadContext(db, threadId).workspace.id),
  };
}
