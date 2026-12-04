import { providerPresetSchema, type RunUsage } from "@chagent/shared";
import { streamText } from "ai";
import { and, eq } from "drizzle-orm";
import { readAgentFile } from "../agents/agent-store.ts";
import type { Database } from "../db/database.ts";
import { agent, member, provider, run } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { conversationHeaders } from "../providers/presets.ts";
import type { createVault } from "../vault/vault.ts";
import { appendEvent } from "./journal.ts";
import type { ModelFactory } from "./model.ts";
import { buildPrompt } from "./prompt.ts";

export type Job = {
  runId: string;
  threadId: string;
  workspaceId: string;
  agentMemberId: string;
};

export type ExecuteDeps = {
  db: Database;
  vault: ReturnType<typeof createVault>;
  modelFactory: ModelFactory;
  notify(workspaceId: string): void;
};

const flushMs = 80;

function agentFileOf(db: Database, agentMemberId: string): string {
  const row = db
    .select({ filePath: agent.filePath })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(eq(member.id, agentMemberId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "Agent introuvable.");
  return row.filePath;
}

/** Reads the agent file at each run, so edits apply to the next answer. */
async function prepare(deps: ExecuteDeps, job: Job) {
  const { db, vault, modelFactory } = deps;
  const file = await readAgentFile(agentFileOf(db, job.agentMemberId));
  const { provider: providerName, model: modelId } = file.header;
  const source = db
    .select()
    .from(provider)
    .where(
      and(
        eq(provider.workspaceId, job.workspaceId),
        eq(provider.name, providerName),
      ),
    )
    .get();
  if (!source) {
    throw new AppError(
      "UNKNOWN_PROVIDER",
      `Le fournisseur « ${providerName} » n’existe plus. Choisissez-en un autre sur la fiche de l’agent.`,
    );
  }
  db.update(run)
    .set({ providerId: source.id, model: modelId })
    .where(eq(run.id, job.runId))
    .run();
  const { runId, threadId, agentMemberId, workspaceId } = job;
  appendEvent(db, workspaceId, "run.started", {
    runId,
    threadId,
    agentMemberId,
    model: modelId,
  });
  deps.notify(workspaceId);
  const model = modelFactory({
    providerName,
    baseUrl: source.baseUrl,
    apiKey: vault.resolve(job.workspaceId, source.apiKeyRef),
    modelId,
    headers: conversationHeaders(
      providerPresetSchema.parse(source.preset),
      job.threadId,
    ),
  });
  return { model, prompt: buildPrompt(db, { threadId, agentMemberId, file }) };
}

/** Groups the text deltas, so the journal gets a few events per second. */
function createTextWriter(deps: ExecuteDeps, job: Job) {
  let pending = "";
  let writtenAt = 0;
  function flush(): void {
    if (!pending) return;
    appendEvent(deps.db, job.workspaceId, "run.text", {
      runId: job.runId,
      threadId: job.threadId,
      delta: pending,
    });
    pending = "";
    writtenAt = Date.now();
    deps.notify(job.workspaceId);
  }
  return {
    push(delta: string): void {
      pending += delta;
      if (Date.now() - writtenAt >= flushMs) flush();
    },
    flush,
  };
}

/** Streams one answer into the journal. Throws on any model failure. */
export async function streamAnswer(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
): Promise<RunUsage | undefined> {
  const { model, prompt } = await prepare(deps, job);
  signal.throwIfAborted();
  const writer = createTextWriter(deps, job);
  try {
    const result = streamText({
      model,
      ...prompt,
      abortSignal: signal,
      // Errors also come through the stream, where they are rethrown.
      onError: () => undefined,
    });
    let usage: RunUsage | undefined;
    for await (const part of result.stream) {
      if (part.type === "text-delta") writer.push(part.text);
      if (part.type === "error") throw part.error;
      if (part.type === "finish") {
        const { inputTokens, outputTokens } = part.totalUsage;
        usage = {
          ...(inputTokens !== undefined && { inputTokens }),
          ...(outputTokens !== undefined && { outputTokens }),
        };
      }
    }
    signal.throwIfAborted();
    return usage;
  } finally {
    writer.flush();
  }
}
