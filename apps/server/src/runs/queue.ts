import { eq } from "drizzle-orm";
import { allowedIn } from "../chat/access.ts";
import { agent, channel, member, thread } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import type { SecretRegistry } from "../secret-registry.ts";
import { runAgent } from "./engines.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { finishRun, type Outcome } from "./finish.ts";
import { createJob, jobOf, type RunServiceDeps } from "./job.ts";
import { resumeRun } from "./pause.ts";

type Active = { job: Job; controller: AbortController; done: Promise<void> };

function failure(
  registry: SecretRegistry,
  error: unknown,
  locale: ReturnType<typeof workspaceLocale>,
): string {
  if (error instanceof AppError) return error.messageIn(locale);
  const detail = error instanceof Error ? error.message : String(error);
  return translate(locale, "runs:errors.modelFailed", {
    detail: registry.mask(detail.slice(0, 500)),
  });
}

async function drive(
  deps: RunServiceDeps,
  execution: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
  answer: string | undefined,
): Promise<void> {
  let outcome: Outcome;
  try {
    const end = await runAgent(execution, job, signal, answer);
    if (end.status === "waiting") {
      execution.notify(job.workspaceId);
      deps.onTurn?.(job, "waiting");
      return;
    }
    outcome = end;
  } catch (error) {
    if (signal.aborted) {
      outcome = { status: "cancelled" };
    } else {
      deps.logger?.warn({ err: error, runId: job.runId }, "Response failed");
      outcome = {
        status: "error",
        error: failure(
          deps.registry,
          error,
          workspaceLocale(deps.db, job.workspaceId),
        ),
      };
    }
  }
  finishRun(deps.db, job, outcome);
  execution.notify(job.workspaceId);
  if (outcome.status === "done") deps.onTurn?.(job, "done");
}

function principal(db: RunServiceDeps["db"], threadId: string): string[] {
  const row = db
    .select({ agent: channel.principalAgentMemberId })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(thread.id, threadId))
    .get();
  return row?.agent ? [row.agent] : [];
}

/** A retired agent keeps its messages and answers no more (D-085). */
function retired(db: RunServiceDeps["db"], memberId: string): boolean {
  const row = db
    .select({ at: agent.retiredAt })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(eq(member.id, memberId))
    .get();
  return row?.at != null;
}

/** Those named, else the principal, among those in the channel. */
function answering(
  db: RunServiceDeps["db"],
  threadId: string,
  named: string[],
): string[] {
  const wanted = named.length > 0 ? named : principal(db, threadId);
  return allowedIn(db, threadId, wanted).filter((id) => !retired(db, id));
}

/** Agents already waiting keep their place; others go after them. */
function joined(queued: string[], agents: string[]): string[] {
  return [...queued, ...agents.filter((agent) => !queued.includes(agent))];
}

async function stop(current: Active | undefined): Promise<void> {
  current?.controller.abort();
  await current?.done;
}

/** Resolves once nothing is running. */
async function allStopped(active: Map<string, Active>): Promise<void> {
  while (active.size > 0) {
    await Promise.all([...active.values()].map((entry) => entry.done));
  }
}

/** One run at a time per thread; messages sent meanwhile get the next one. */
export function createRunQueue(deps: RunServiceDeps, execution: ExecuteDeps) {
  const active = new Map<string, Active>();
  /** Agents to answer next in each thread, in order (D-048). */
  const followUps = new Map<string, string[]>();

  function start(threadId: string, agentMemberId: string): string {
    const job = createJob(deps.db, threadId, agentMemberId);
    launch(job, undefined);
    return job.runId;
  }

  /** Starts the next agent waiting its turn in the thread. */
  function next(threadId: string): void {
    const [agent, ...rest] = followUps.get(threadId) ?? [];
    if (rest.length > 0) followUps.set(threadId, rest);
    else followUps.delete(threadId);
    if (agent !== undefined) start(threadId, agent);
  }

  function launch(job: Job, answer: string | undefined): void {
    const { threadId } = job;
    const controller = new AbortController();
    const done = Promise.resolve()
      .then(() => drive(deps, execution, job, controller.signal, answer))
      .catch((error: unknown) => {
        deps.logger?.error({ err: error, runId: job.runId }, "Run not closed");
      })
      .finally(() => {
        active.delete(threadId);
        deps.onRunEnded?.(job.agentMemberId);
        next(threadId);
      });
    active.set(threadId, { job, controller, done });
  }

  /** Continues a waiting run, with the answer to its question if any. */
  function resume(runId: string, answer?: string): void {
    const job = jobOf(deps.db, runId);
    if (job.status !== "waiting") return;
    if (execution.wakeups.has(runId)) {
      // An open CLI turn waits on this run: it goes on where it stopped.
      resumeRun(deps.db, runId);
      execution.wakeups.wake(runId, answer);
      return;
    }
    if (active.has(job.threadId)) return;
    resumeRun(deps.db, runId);
    launch(job, answer);
  }

  /** The named agents answer one after the other, else the principal (D-048). */
  function respond(threadId: string, named: string[] = []): void {
    const agents = answering(deps.db, threadId, named);
    followUps.set(threadId, joined(followUps.get(threadId) ?? [], agents));
    if (!active.has(threadId)) next(threadId);
  }

  return {
    start,
    respond,
    resume,
    runningIn: (threadId: string) => active.get(threadId)?.job.runId,
    /** Resolves once the thread's current run stopped. */
    stopped: async (threadId: string) => active.get(threadId)?.done,
    async cancel(threadId: string, runId: string): Promise<void> {
      if (active.get(threadId)?.job.runId !== runId) return;
      followUps.delete(threadId);
      await stop(active.get(threadId));
    },
    idle: () => allStopped(active),
  };
}
