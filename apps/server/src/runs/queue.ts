import { eq } from "drizzle-orm";
import { channel, thread } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { SecretRegistry } from "../secret-registry.ts";
import { type ExecuteDeps, type Job, streamAnswer } from "./execute.ts";
import { finishRun, type Outcome } from "./finish.ts";
import { createJob, type RunServiceDeps } from "./job.ts";

type Active = { job: Job; controller: AbortController; done: Promise<void> };

function failure(registry: SecretRegistry, error: unknown): string {
  if (error instanceof AppError) return error.message;
  const detail = error instanceof Error ? error.message : String(error);
  return registry.mask(`Le modèle n’a pas répondu : ${detail.slice(0, 500)}`);
}

async function drive(
  deps: RunServiceDeps,
  execution: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
): Promise<void> {
  let outcome: Outcome;
  try {
    const answer = await streamAnswer(execution, job, signal);
    outcome = { status: "done", ...answer };
  } catch (error) {
    if (signal.aborted) {
      outcome = { status: "cancelled" };
    } else {
      deps.logger?.warn({ err: error, runId: job.runId }, "Réponse en échec");
      outcome = { status: "error", error: failure(deps.registry, error) };
    }
  }
  finishRun(deps.db, job, outcome);
  execution.notify(job.workspaceId);
}

/** One run at a time per thread; messages sent meanwhile get the next one. */
export function createRunQueue(deps: RunServiceDeps, execution: ExecuteDeps) {
  const active = new Map<string, Active>();
  const followUps = new Set<string>();

  function start(threadId: string, agentMemberId: string): string {
    const job = createJob(deps.db, threadId, agentMemberId);
    const controller = new AbortController();
    const done = Promise.resolve()
      .then(() => drive(deps, execution, job, controller.signal))
      .catch((error: unknown) => {
        deps.logger?.error({ err: error, runId: job.runId }, "Run non clos");
      })
      .finally(() => {
        active.delete(threadId);
        if (followUps.delete(threadId)) respond(threadId);
      });
    active.set(threadId, { job, controller, done });
    return job.runId;
  }

  /** Has the channel's principal agent, if any, answer in this thread. */
  function respond(threadId: string): void {
    const row = deps.db
      .select({ agent: channel.principalAgentMemberId })
      .from(thread)
      .innerJoin(channel, eq(channel.id, thread.channelId))
      .where(eq(thread.id, threadId))
      .get();
    if (!row?.agent) return;
    if (active.has(threadId)) followUps.add(threadId);
    else start(threadId, row.agent);
  }

  return {
    start,
    respond,
    runningIn: (threadId: string) => active.get(threadId)?.job.runId,
    async cancel(threadId: string, runId: string): Promise<void> {
      const current = active.get(threadId);
      if (current?.job.runId !== runId) return;
      followUps.delete(threadId);
      current.controller.abort();
      await current.done;
    },
    /** Resolves once nothing is running. */
    async idle(): Promise<void> {
      while (active.size > 0) {
        await Promise.all([...active.values()].map((entry) => entry.done));
      }
    },
  };
}
