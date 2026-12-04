import type { ToolCall } from "@chagent/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { toolCall } from "../db/schema.ts";
import type { Verdict } from "../permissions/authorize.ts";
import type { ComputerToolName, ToolOutcome } from "./computer-tools.ts";

type Row = typeof toolCall.$inferSelect;

const statusOf = {
  allow: "running",
  ask: "pending",
  deny: "denied",
} as const satisfies Record<Verdict, Row["status"]>;

export const refusedByRule =
  "Refusé : tes permissions ne te le permettent pas. Ne réessaie pas ; explique à l’humain ce qu’il faudrait.";

/** Records a call with authorize()'s verdict: the decision journal. */
export function recordCall(
  db: Database,
  input: {
    runId: string;
    threadId: string;
    callId: string;
    toolName: ComputerToolName;
    input: unknown;
    summary: string;
    verdict: Verdict;
  },
): Row {
  const denied = input.verdict === "deny";
  const row = {
    id: newId(),
    runId: input.runId,
    threadId: input.threadId,
    callId: input.callId,
    toolName: input.toolName,
    inputJson: input.input,
    summary: input.summary,
    verdict: input.verdict,
    status: statusOf[input.verdict],
    decidedBy: null,
    resultText: denied ? refusedByRule : null,
    displayText: null,
    exitCode: null,
    startedAt: new Date(),
    endedAt: denied ? new Date() : null,
  } satisfies Row;
  db.insert(toolCall).values(row).run();
  return row;
}

export function completeCall(
  db: Database,
  id: string,
  outcome: ToolOutcome,
): void {
  db.update(toolCall)
    .set({
      status: outcome.failed ? "error" : "done",
      resultText: outcome.forModel,
      displayText: outcome.display,
      exitCode: outcome.exitCode,
      endedAt: new Date(),
    })
    .where(eq(toolCall.id, id))
    .run();
}

export function failCall(db: Database, id: string, reason: string): void {
  db.update(toolCall)
    .set({
      status: "error",
      resultText: reason,
      displayText: reason,
      endedAt: new Date(),
    })
    .where(eq(toolCall.id, id))
    .run();
}

/** A human answers a pending call. Returns false when it no longer waits. */
export function decideCall(
  db: Database,
  input: { id: string; allow: boolean; userId: string; reason?: string },
): boolean {
  const reason = input.reason?.trim();
  const refusal = reason
    ? `Refusé par l’humain : ${reason}`
    : "Refusé par l’humain. Demande-lui ce qu’il préfère.";
  const changed = db
    .update(toolCall)
    .set({
      status: input.allow ? "running" : "denied",
      decidedBy: input.userId,
      ...(!input.allow && {
        resultText: refusal,
        displayText: refusal,
        endedAt: new Date(),
      }),
    })
    .where(and(eq(toolCall.id, input.id), eq(toolCall.status, "pending")))
    .run();
  return changed.changes === 1;
}

export function callOf(db: Database, id: string): Row | undefined {
  return db.select().from(toolCall).where(eq(toolCall.id, id)).get();
}

export function runCalls(db: Database, runId: string): Row[] {
  return db
    .select()
    .from(toolCall)
    .where(eq(toolCall.runId, runId))
    .orderBy(asc(toolCall.id))
    .all();
}

export function callsByModelId(
  db: Database,
  runId: string,
  callIds: string[],
): Row[] {
  if (callIds.length === 0) return [];
  return db
    .select()
    .from(toolCall)
    .where(and(eq(toolCall.runId, runId), inArray(toolCall.callId, callIds)))
    .all();
}

/** At startup: a call cut short by a restart did not finish. */
export function interruptCalls(db: Database, runId: string): void {
  db.update(toolCall)
    .set({
      status: "error",
      resultText: "Interrompu par un redémarrage du serveur.",
      displayText: "Interrompu par un redémarrage du serveur.",
      endedAt: new Date(),
    })
    .where(and(eq(toolCall.runId, runId), eq(toolCall.status, "running")))
    .run();
}

export function threadToolCalls(db: Database, threadId: string): ToolCall[] {
  return db
    .select()
    .from(toolCall)
    .where(eq(toolCall.threadId, threadId))
    .orderBy(asc(toolCall.id))
    .all()
    .map((row) => ({
      id: row.id,
      runId: row.runId,
      toolName: row.toolName,
      summary: row.summary,
      status: row.status,
      output: row.displayText,
      exitCode: row.exitCode,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt?.toISOString() ?? null,
    }));
}
