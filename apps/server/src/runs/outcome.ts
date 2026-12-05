import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { message, run } from "../db/schema.ts";

/** The text the run posted, and how it stopped. */
export function runOutcome(db: Database, runId: string) {
  const row = db.select().from(run).where(eq(run.id, runId)).get();
  const texts = db
    .select({ body: message.bodyMd })
    .from(message)
    .where(and(eq(message.runId, runId), eq(message.hidden, false)))
    .orderBy(asc(message.createdAt), asc(message.id))
    .all();
  return {
    status: row?.status,
    error: row?.error ?? null,
    reply: texts
      .map((text) => text.body)
      .join("\n\n")
      .trim(),
  };
}
