import { and, eq } from "drizzle-orm";
import { readAgentFile } from "../agents/agent-store.ts";
import { provider } from "../db/schema.ts";
import { runClaude } from "./claude-run.ts";
import { runCodex } from "./codex-run.ts";
import { agentFileOf, type ExecuteDeps, type Job } from "./execute.ts";
import { type LoopEnd, runLoop } from "./loop.ts";

/** The provider preset the agent answers with, if its provider still exists. */
async function presetOf(
  deps: ExecuteDeps,
  job: Job,
): Promise<string | undefined> {
  const file = await readAgentFile(agentFileOf(deps.db, job.agentMemberId));
  return deps.db
    .select({ preset: provider.preset })
    .from(provider)
    .where(
      and(
        eq(provider.workspaceId, job.workspaceId),
        eq(provider.name, file.header.provider),
      ),
    )
    .get()?.preset;
}

/** Runs a turn with the loop of the agent's provider: ours, or its CLI's. */
export async function runAgent(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
  answer: string | undefined,
): Promise<LoopEnd> {
  const preset = await presetOf(deps, job);
  if (preset === "chatgpt") return runCodex(deps, job, signal, answer);
  if (preset === "claude") return runClaude(deps, job, signal, answer);
  return runLoop(deps, job, signal, answer);
}
