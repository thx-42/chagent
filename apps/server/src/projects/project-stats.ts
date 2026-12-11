import type { ProjectStats } from "@felis/shared";
import { count, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import {
  channel,
  message,
  projectSession,
  run,
  thread,
  toolCall,
} from "../db/schema.ts";
import { totals, workMs } from "../runs/stats.ts";

/** The project's own conversation and the threads of its sessions, ended ones too. */
function threadsOf(db: Database, projectId: string): string[] {
  const own = db
    .select({ id: thread.id })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(channel.projectId, projectId))
    .all();
  const sessions = db
    .select({ id: projectSession.threadId })
    .from(projectSession)
    .where(eq(projectSession.projectId, projectId))
    .all();
  return [...new Set([...own, ...sessions].map((row) => row.id))];
}

/** Computed without any model, and without the project running. */
export function projectStats(db: Database, projectId: string): ProjectStats {
  const ids = threadsOf(db, projectId);
  const messages = db
    .select({ n: count() })
    .from(message)
    .where(inArray(message.threadId, ids))
    .get();
  const runs = db.select().from(run).where(inArray(run.threadId, ids)).all();
  const calls = db
    .select({ n: count() })
    .from(toolCall)
    .where(inArray(toolCall.threadId, ids))
    .get();
  return {
    messages: messages?.n ?? 0,
    totals: totals(runs),
    toolCalls: calls?.n ?? 0,
    workMs: workMs(runs),
  };
}
