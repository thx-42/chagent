import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { thread } from "../db/schema.ts";

/** Whether the thread's agent works without any tool (a workflow node, D-090). */
export function toolsOffIn(db: Database, threadId: string): boolean {
  return (
    db
      .select({ off: thread.toolsOff })
      .from(thread)
      .where(eq(thread.id, threadId))
      .get()?.off ?? false
  );
}
