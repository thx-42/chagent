import type { Card } from "@chagent/shared";
import type { ModelMessage } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { postMessage } from "../chat/post-message.ts";
import type { Database } from "../db/database.ts";
import { run } from "../db/schema.ts";
import type { Job } from "./execute.ts";
import { postedChars } from "./finish.ts";
import { appendEvent, runText } from "./journal.ts";

// The steps were written by the AI SDK; they are only read back for it.
const stepsSchema = z.array(z.custom<ModelMessage>((value) => value !== null));

export function loadSteps(db: Database, runId: string): ModelMessage[] {
  const row = db
    .select({ steps: run.stepsJson })
    .from(run)
    .where(eq(run.id, runId))
    .get();
  return stepsSchema.parse(row?.steps ?? []);
}

export function saveSteps(
  db: Database,
  runId: string,
  steps: ModelMessage[],
): void {
  db.update(run).set({ stepsJson: steps }).where(eq(run.id, runId)).run();
}

/**
 * What the agent wrote before acting becomes a message, so its actions show
 * after the words that announce them.
 */
export function postText(db: Database, job: Job): void {
  const whole = runText(db, job.runId);
  const text = whole.slice(postedChars(db, job.runId)).trim();
  db.transaction(() => {
    if (text) {
      postMessage(db, {
        threadId: job.threadId,
        authorMemberId: job.agentMemberId,
        bodyMd: text,
        runId: job.runId,
      });
    }
    db.update(run)
      .set({ postedChars: whole.length })
      .where(eq(run.id, job.runId))
      .run();
  });
}

/**
 * Pauses a run until a human decides or answers: what the agent wrote so far
 * becomes a message, with the question if it asked one.
 */
export function pauseRun(
  db: Database,
  job: Job,
  ask?: { card?: Card | undefined; question?: string | undefined },
): void {
  const { runId, threadId, workspaceId } = job;
  const whole = runText(db, runId);
  const text = whole.slice(postedChars(db, runId)).trim();
  const body = [text, ask?.question].filter(Boolean).join("\n\n");
  db.transaction(() => {
    if (body || ask?.card) {
      postMessage(db, {
        threadId,
        authorMemberId: job.agentMemberId,
        bodyMd: body,
        runId,
        ...(ask?.card && { card: ask.card }),
      });
    }
    db.update(run)
      .set({ status: "waiting", postedChars: whole.length })
      .where(eq(run.id, runId))
      .run();
    appendEvent(db, workspaceId, "run.waiting", { runId, threadId });
  });
}

export function resumeRun(db: Database, runId: string): void {
  db.update(run).set({ status: "running" }).where(eq(run.id, runId)).run();
}
