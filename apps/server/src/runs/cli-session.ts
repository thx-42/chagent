import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { cliSession } from "../db/schema.ts";
import type { Job } from "./execute.ts";

type Session = typeof cliSession.$inferSelect;

/** The CLI session of this agent in this thread, if it used this provider. */
export function sessionOf(
  db: Database,
  job: Job,
  wanted: { providerId: string; toolsKey: string },
): Session | undefined {
  const row = db
    .select()
    .from(cliSession)
    .where(
      and(
        eq(cliSession.threadId, job.threadId),
        eq(cliSession.agentMemberId, job.agentMemberId),
      ),
    )
    .get();
  return row?.providerId === wanted.providerId &&
    row.toolsKey === wanted.toolsKey
    ? row
    : undefined;
}

export function saveSession(
  db: Database,
  job: Job,
  session: {
    providerId: string;
    toolsKey: string;
    sessionId: string;
    seen: string | null;
  },
): void {
  const values = {
    threadId: job.threadId,
    agentMemberId: job.agentMemberId,
    providerId: session.providerId,
    sessionId: session.sessionId,
    toolsKey: session.toolsKey,
    seenMessageId: session.seen,
  };
  db.insert(cliSession)
    .values(values)
    .onConflictDoUpdate({
      target: [cliSession.threadId, cliSession.agentMemberId],
      set: values,
    })
    .run();
}
