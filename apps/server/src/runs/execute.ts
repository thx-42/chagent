import {
  type AgentAppearance,
  type Card,
  providerPresetSchema,
  type RunUsage,
} from "@chagent/shared";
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
import { agentTools, cardFromCall } from "./tools.ts";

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
  const prompt = buildPrompt(db, { threadId, agentMemberId, file });
  return { model, prompt, appearance: file.header.appearance };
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

export type Answer = {
  usage: RunUsage | undefined;
  card: Card | undefined;
};

const badCall =
  "Le modèle a mal formé sa proposition. Relancez un tour ou changez de modèle.";

type Agent = { memberId: string; appearance: AgentAppearance };

function callModel(
  model: Awaited<ReturnType<typeof prepare>>["model"],
  prompt: Awaited<ReturnType<typeof prepare>>["prompt"],
  signal: AbortSignal,
) {
  return streamText({
    model,
    ...prompt,
    tools: agentTools,
    abortSignal: signal,
    // Errors also come through the stream, where they are rethrown.
    onError: () => undefined,
  });
}

/** Reads the stream: text goes to the journal, one tool call becomes a card. */
async function collect(
  stream: ReturnType<typeof callModel>["stream"],
  writer: ReturnType<typeof createTextWriter>,
  agent: Agent,
): Promise<Answer> {
  const answer: Answer = { usage: undefined, card: undefined };
  let refused = false;
  let wrote = false;
  for await (const part of stream) {
    if (part.type === "text-delta") {
      writer.push(part.text);
      wrote ||= part.text.trim() !== "";
    }
    if (part.type === "error") throw part.error;
    if (part.type === "tool-call") {
      const card = cardFromCall(part, agent);
      answer.card ??= card;
      refused ||= card === undefined;
    }
    if (part.type === "finish") {
      const { inputTokens, outputTokens } = part.totalUsage;
      answer.usage = {
        ...(inputTokens !== undefined && { inputTokens }),
        ...(outputTokens !== undefined && { outputTokens }),
      };
    }
  }
  if (refused && !answer.card && !wrote) {
    throw new AppError("MODEL_BAD_TOOL_CALL", badCall);
  }
  return answer;
}

/** Streams one answer into the journal. Throws on any model failure. */
export async function streamAnswer(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
): Promise<Answer> {
  const { model, prompt, appearance } = await prepare(deps, job);
  signal.throwIfAborted();
  const writer = createTextWriter(deps, job);
  try {
    const result = callModel(model, prompt, signal);
    const agent = { memberId: job.agentMemberId, appearance };
    const answer = await collect(result.stream, writer, agent);
    signal.throwIfAborted();
    return answer;
  } finally {
    writer.flush();
  }
}
