import type { ToolDecision } from "@chagent/shared";
import { and, desc, eq } from "drizzle-orm";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { requireMember } from "../api/session.ts";
import type { Database } from "../db/database.ts";
import { message, run } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { agentFileOf, type ExecuteDeps } from "./execute.ts";
import { jobOf } from "./job.ts";
import { execute, toolTouched } from "./loop.ts";
import { threadContext } from "./prompt.ts";
import { callOf, decideCall, runCalls } from "./tool-calls.ts";

type Resume = (runId: string, answer?: string) => void;

function waitingRun(db: Database, threadId: string) {
  return db
    .select({ id: run.id })
    .from(run)
    .where(and(eq(run.threadId, threadId), eq(run.status, "waiting")))
    .orderBy(desc(run.id))
    .get();
}

const pendingOf = (db: Database, runId: string) =>
  runCalls(db, runId).filter((row) => row.status === "pending");

/**
 * A human wrote in a thread where a run waits: the message answers its
 * question, or explains why its pending calls are refused. Returns false when
 * no run waits there.
 */
export function answerWaiting(
  db: Database,
  input: {
    threadId: string;
    messageId: string;
    bodyMd: string;
    userId: string;
  },
  resume: Resume,
): boolean {
  const waiting = waitingRun(db, input.threadId);
  if (!waiting) return false;
  // The run already sees this message as its answer, not as history.
  db.update(message)
    .set({ runId: waiting.id })
    .where(eq(message.id, input.messageId))
    .run();
  const pending = pendingOf(db, waiting.id);
  for (const row of pending) {
    decideCall(db, {
      id: row.id,
      allow: false,
      userId: input.userId,
      reason: input.bodyMd,
    });
  }
  resume(waiting.id, pending.length > 0 ? undefined : input.bodyMd);
  return true;
}

/** Gives the agent full access: a human click on its power zone. */
async function grantFullAccess(db: Database, agentMemberId: string) {
  const path = agentFileOf(db, agentMemberId);
  const file = await readAgentFile(path);
  const { access: _dropped, ...header } = file.header;
  await writeAgentFile(path, { ...file, header });
}

/** A human allows or denies a pending call; the run resumes once none waits. */
export async function decide(
  deps: ExecuteDeps,
  input: { userId: string; toolCallId: string; decision: ToolDecision },
  resume: Resume,
): Promise<void> {
  const { db } = deps;
  const row = callOf(db, input.toolCallId);
  if (!row) throw new AppError("NOT_FOUND", "Action introuvable.");
  const job = jobOf(db, row.runId);
  requireMember(db, input.userId, threadContext(db, job.threadId).workspace.id);
  const { decision, reason } = input.decision;
  const allow = decision !== "deny";
  if (decision === "always") await grantFullAccess(db, job.agentMemberId);
  // Full access answers the other calls that wait too.
  const targets = decision === "always" ? pendingOf(db, row.runId) : [row];
  for (const target of targets) {
    const decided = decideCall(db, {
      id: target.id,
      allow,
      userId: input.userId,
      ...(reason !== undefined && { reason }),
    });
    if (!decided && target.id === row.id) {
      throw new AppError("ALREADY_DECIDED", "Cette action a déjà été décidée.");
    }
    if (decided && allow) {
      await execute(deps, job, target.id, {
        toolName: target.toolName,
        input: target.inputJson,
      });
    } else if (decided) {
      toolTouched(deps, job, target.id);
    }
  }
  if (pendingOf(db, row.runId).length === 0) resume(row.runId);
}
