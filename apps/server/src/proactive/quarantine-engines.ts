import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { apiKeyPresetSchema } from "@chagent/shared";
import { generateText, Output } from "ai";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { readAgentFile } from "../agents/agent-store.ts";
import { provider, workspace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { apiKeyRefOf } from "../providers/presets.ts";
import { claudeOptions } from "../runs/claude-options.ts";
import { followClaude } from "../runs/claude-stream.ts";
import { claudeServer } from "../runs/claude-tools.ts";
import { threadOpened, turnFailure } from "../runs/codex-run.ts";
import { runCodexTurn } from "../runs/codex-turn.ts";
import { agentFileOf, type ExecuteDeps } from "../runs/execute.ts";
import {
  type QuarantineReading,
  type QuarantineRequest,
  quarantinePrompt,
  readingSchema,
  toReading,
} from "./quarantine.ts";

export type QuarantineDeps = Pick<
  ExecuteDeps,
  "db" | "vault" | "modelFactory" | "dataDir" | "codex"
>;

/** The tool Claude Code answers through when a turn has an output format. */
const structuredOutputTool = "StructuredOutput";

type Reader = {
  deps: QuarantineDeps;
  source: typeof provider.$inferSelect;
  model: string;
  workspaceId: string;
  timeZone: string;
  signal: AbortSignal;
  request: QuarantineRequest;
};

/** The agent's provider and model: whose model reads, without any tool. */
async function readerOf(
  deps: QuarantineDeps,
  input: { workspaceId: string; agentMemberId: string },
) {
  const { header } = await readAgentFile(
    agentFileOf(deps.db, input.agentMemberId),
  );
  const source = deps.db
    .select()
    .from(provider)
    .where(
      and(
        eq(provider.workspaceId, input.workspaceId),
        eq(provider.name, header.provider),
      ),
    )
    .get();
  const place = deps.db
    .select({ timezone: workspace.timezone })
    .from(workspace)
    .where(eq(workspace.id, input.workspaceId))
    .get();
  if (!source || !place) {
    throw new AppError("UNKNOWN_PROVIDER", "runs:errors.providerGone", {
      params: { name: header.provider },
    });
  }
  return { source, model: header.model, timeZone: place.timezone };
}

async function withApiKey(reader: Reader): Promise<unknown> {
  const { deps, source, request } = reader;
  const preset = apiKeyPresetSchema.parse(source.preset);
  const { instructions, message } = quarantinePrompt(request);
  const result = await generateText({
    model: deps.modelFactory({
      providerName: source.name,
      baseUrl: source.baseUrl,
      apiKey: deps.vault.resolve(reader.workspaceId, apiKeyRefOf(source)),
      modelId: reader.model,
      preset,
    }),
    instructions,
    messages: [{ role: "user", content: message }],
    output: Output.object({ schema: readingSchema(request) }),
    abortSignal: reader.signal,
  });
  return result.output;
}

async function withClaude(reader: Reader): Promise<unknown> {
  const { deps, source, request } = reader;
  const { instructions, message } = quarantinePrompt(request);
  const controller = new AbortController();
  const stop = () => controller.abort(reader.signal.reason);
  reader.signal.addEventListener("abort", stop, { once: true });
  try {
    const options = await claudeOptions(deps, {
      source,
      model: reader.model,
      instructions,
      // No tool of ours: the reading is the turn's structured output.
      tools: claudeServer({}, async () => ({ text: "" })),
      controller,
      locale: request.locale,
    });
    let output: unknown;
    async function* keepOutput(messages: AsyncIterable<SDKMessage>) {
      for await (const item of messages) {
        if (item.type === "result" && item.subtype === "success") {
          output = item.structured_output;
        }
        yield item;
      }
    }
    const turn = query({
      prompt: message,
      options: {
        ...options,
        mcpServers: {},
        allowedTools: [],
        persistSession: false,
        // Only the reading itself may pass; any other tool is refused.
        canUseTool: async (name, input) =>
          name === structuredOutputTool
            ? { behavior: "allow", updatedInput: input }
            : {
                behavior: "deny",
                message: translate(request.locale, "runs:model.toolNotAllowed"),
              },
        outputFormat: {
          type: "json_schema",
          schema: z.toJSONSchema(readingSchema(request)),
        },
      },
    });
    await followClaude(
      keepOutput(turn),
      {
        text: () => undefined,
        tool: () => undefined,
        session: () => undefined,
        rateLimit: () => undefined,
      },
      reader.timeZone,
      request.locale,
    );
    return output;
  } finally {
    reader.signal.removeEventListener("abort", stop);
  }
}

async function withCodex(reader: Reader): Promise<unknown> {
  const { deps, source, request } = reader;
  const pool = deps.codex;
  if (!pool) throw new AppError("NO_CODEX", "runs:errors.noCodex");
  const { instructions, message } = quarantinePrompt(request);
  const link = await pool.acquire(source.id);
  try {
    const started = await link.rpc.request(
      "thread/start",
      {
        model: reader.model,
        cwd: link.workDir,
        approvalPolicy: "never",
        sandbox: "read-only",
        developerInstructions: instructions,
        ephemeral: true,
        dynamicTools: [],
      },
      threadOpened,
    );
    let said = "";
    await runCodexTurn(
      {
        signal: reader.signal,
        writer: {
          push: (delta) => {
            said += delta;
          },
          flush: () => undefined,
        },
        // Only the last message is the reading.
        nextMessage: () => {
          said = "";
        },
        run: async () => ({ text: "" }),
      },
      link,
      {
        threadId: started.thread.id,
        text: message,
        effort: undefined,
        outputSchema: z.toJSONSchema(readingSchema(request)),
      },
      turnFailure(pool, source.id, reader.timeZone, request.locale),
    );
    return parseJson(said);
  } finally {
    link.release();
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new AppError("QUARANTINE_FAILED", "runs:errors.quarantineFailed", {
      cause: error,
    });
  }
}

/**
 * Reads outside content with the model of an agent, without any tool, and
 * returns only a checked description of it (D-081).
 */
export async function readInQuarantine(
  deps: QuarantineDeps,
  input: QuarantineRequest & {
    workspaceId: string;
    agentMemberId: string;
    signal: AbortSignal;
  },
): Promise<QuarantineReading> {
  const reader: Reader = {
    deps,
    ...(await readerOf(deps, input)),
    workspaceId: input.workspaceId,
    signal: input.signal,
    request: input,
  };
  const preset = reader.source.preset;
  const read =
    preset === "claude"
      ? withClaude
      : preset === "chatgpt"
        ? withCodex
        : withApiKey;
  return toReading(input, await read(reader));
}
