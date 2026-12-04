import { eq } from "drizzle-orm";
import { run } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { ExecuteDeps } from "./execute.ts";
import { finishRun } from "./finish.ts";
import { jobOf, type RunServiceDeps } from "./job.ts";
import { createRunQueue } from "./queue.ts";
import { createSignals } from "./signals.ts";

export function createRunService(deps: RunServiceDeps) {
  const signals = createSignals();
  const execution: ExecuteDeps = { ...deps, notify: signals.notify };
  const queue = createRunQueue(deps, execution);

  return {
    signals,
    respond: queue.respond,
    idle: queue.idle,
    async cancel(runId: string): Promise<void> {
      await queue.cancel(jobOf(deps.db, runId).threadId, runId);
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
    /** At startup: runs left running by a stopped server are interrupted. */
    recover(): void {
      const orphans = deps.db
        .select({ id: run.id })
        .from(run)
        .where(eq(run.status, "running"))
        .all();
      for (const { id } of orphans) {
        const job = jobOf(deps.db, id);
        if (queue.runningIn(job.threadId) === id) continue;
        finishRun(deps.db, job, {
          status: "interrupted",
          error: "La réponse a été interrompue par un redémarrage.",
        });
      }
    },
  };
}

export type RunService = ReturnType<typeof createRunService>;
