import { type WorkspaceEvent, workspaceEventSchema } from "@chagent/shared";
import { and, asc, eq, gt, max } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/database.ts";
import { event } from "../db/schema.ts";

type Payload<T> = Extract<WorkspaceEvent, { type: T }>["payload"];

export function appendEvent<T extends WorkspaceEvent["type"]>(
  db: Database,
  workspaceId: string,
  type: T,
  payload: Payload<T>,
): void {
  const runId = "runId" in payload ? payload.runId : null;
  db.insert(event)
    .values({
      workspaceId,
      runId,
      type,
      payloadJson: payload,
      createdAt: new Date(),
    })
    .run();
}

export function readEvents(
  db: Database,
  workspaceId: string,
  after: number,
): WorkspaceEvent[] {
  return db
    .select()
    .from(event)
    .where(and(eq(event.workspaceId, workspaceId), gt(event.seq, after)))
    .orderBy(asc(event.seq))
    .limit(500)
    .all()
    .map((row) =>
      workspaceEventSchema.parse({
        seq: row.seq,
        type: row.type,
        payload: row.payloadJson,
      }),
    );
}

export function lastSeq(db: Database, workspaceId: string): number {
  const row = db
    .select({ seq: max(event.seq) })
    .from(event)
    .where(eq(event.workspaceId, workspaceId))
    .get();
  return row?.seq ?? 0;
}

const textPayload = z.object({ delta: z.string() });

/** The text a run has produced so far. */
export function runText(db: Database, runId: string): string {
  return db
    .select({ payload: event.payloadJson })
    .from(event)
    .where(and(eq(event.runId, runId), eq(event.type, "run.text")))
    .orderBy(asc(event.seq))
    .all()
    .map((row) => textPayload.parse(row.payload).delta)
    .join("");
}
