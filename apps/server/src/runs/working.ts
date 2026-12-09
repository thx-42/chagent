import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { run } from "../db/schema.ts";

/** The agents (member ids) writing or thinking in a thread right now. */
export function workingIn(db: Database, threadId: string): string[] {
  return db
    .selectDistinct({ id: run.agentMemberId })
    .from(run)
    .where(and(eq(run.threadId, threadId), eq(run.status, "running")))
    .all()
    .map((row) => row.id);
}
