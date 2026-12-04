import { inArray } from "drizzle-orm";
import { run } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { answerWaiting, decide } from "./decisions.ts";
import type { ExecuteDeps } from "./execute.ts";
import { finishRun } from "./finish.ts";
import { jobOf, type RunServiceDeps } from "./job.ts";
import { createRunQueue } from "./queue.ts";
import { createSignals } from "./signals.ts";
import { decideCall, interruptCalls, runCalls } from "./tool-calls.ts";

export function createRunService(deps: RunServiceDeps) {
  const signals = createSignals();
  const execution: ExecuteDeps = { ...deps, notify: signals.notify };
  const queue = createRunQueue(deps, execution);

  return {
    signals,
    /** A human message in a thread: answers a waiting run, or starts one. */
    respond(
      threadId: string,
      posted?: { messageId: string; bodyMd: string; userId: string },
    ): void {
      const answered =
        posted !== undefined &&
        answerWaiting(deps.db, { threadId, ...posted }, queue.resume);
      if (!answered) queue.respond(threadId);
    },
    decide: (input: Parameters<typeof decide>[1]) =>
      decide(execution, input, queue.resume),
    idle: queue.idle,
    async cancel(runId: string): Promise<void> {
      const job = jobOf(deps.db, runId);
      if (job.status === "waiting") {
        // Nothing runs: the questions and requests it left are closed.
        for (const row of runCalls(deps.db, runId)) {
          if (row.status === "pending") {
            decideCall(deps.db, { id: row.id, allow: false, userId: "" });
          }
        }
        finishRun(deps.db, job, { status: "cancelled" });
        signals.notify(job.workspaceId);
        return;
      }
      await queue.cancel(job.threadId, runId);
    },
    retry(runId: string): string {
      const previous = jobOf(deps.db, runId);
      if (queue.runningIn(previous.threadId) || previous.status === "done") {
        throw new AppError(
          "RUN_NOT_RETRYABLE",
          "Cette réponse ne peut pas être relancée maintenant.",
        );
      }
      return queue.start(previous.threadId, previous.agentMemberId);
    },
    /**
     * At startup: runs left running by a stopped server are interrupted, and
     * so are the calls they were running. Waiting runs keep waiting.
     */
    recover(): void {
      const orphans = deps.db
        .select({ id: run.id, status: run.status })
        .from(run)
        .where(inArray(run.status, ["running", "waiting"]))
        .all();
      for (const { id, status } of orphans) {
        const job = jobOf(deps.db, id);
        if (queue.runningIn(job.threadId) === id) continue;
        interruptCalls(deps.db, id);
        if (status === "waiting") {
          // A call allowed just before the restart ended in error: go on.
          queue.resume(id);
          continue;
        }
        finishRun(deps.db, job, {
          status: "interrupted",
          error: "La réponse a été interrompue par un redémarrage.",
        });
      }
    },
  };
}

export type RunService = ReturnType<typeof createRunService>;
