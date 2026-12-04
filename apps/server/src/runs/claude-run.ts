import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Options, query } from "@anthropic-ai/claude-agent-sdk";
import type { AgentFile } from "@chagent/shared";
import { AppError } from "../errors.ts";
import { claudeEnv } from "../providers/claude/env.ts";
import { noteClaudeLimit } from "../providers/claude/quotas.ts";
import { apiKeyRefOf } from "../providers/presets.ts";
import { subscriptionDir } from "../providers/subscriptions.ts";
import type { CliTurn } from "./bridge.ts";
import { followClaude } from "./claude-stream.ts";
import { claudeServerName, claudeToolServer } from "./claude-tools.ts";
import { cliBase } from "./cli-base.ts";
import { cliPrompt, interruptedNote } from "./cli-prompt.ts";
import { saveSession, sessionOf } from "./cli-session.ts";
import { effortFor } from "./effort.ts";
import {
  createTextWriter,
  type ExecuteDeps,
  type Job,
  startRun,
} from "./execute.ts";
import { reportActivity } from "./journal.ts";
import type { LoopEnd } from "./loop.ts";
import { threadContext } from "./prompt.ts";
import { toolsFor } from "./tools.ts";

type Source = Awaited<ReturnType<typeof startRun>>["source"];

/** Everything Claude gets: our tools only, no settings from the machine. */
async function options(
  deps: ExecuteDeps,
  turn: CliTurn,
  input: {
    source: Source;
    file: AgentFile;
    prompt: { instructions: string; text: string };
    controller: AbortController;
  },
): Promise<Options> {
  const { source, file } = input;
  const dataDir = deps.dataDir ?? "";
  const configDir = subscriptionDir(dataDir, source.id);
  const workDir = join(configDir, "work");
  await mkdir(workDir, { recursive: true, mode: 0o700 });
  const effort = effortFor(file.header, [
    { role: "user", content: input.prompt.text },
  ]);
  return {
    cwd: workDir,
    env: claudeEnv({
      configDir,
      token: deps.vault.resolve(source.workspaceId, apiKeyRefOf(source)),
    }),
    tools: [],
    settingSources: [],
    mcpServers: { [claudeServerName]: claudeToolServer(deps, turn) },
    allowedTools: [`mcp__${claudeServerName}__*`],
    // Anything else asks: refuse it, Claude's own tools never run here (D-040).
    canUseTool: async () => ({
      behavior: "deny",
      message: "Outil non permis.",
    }),
    systemPrompt: input.prompt.instructions,
    model: file.header.model,
    includePartialMessages: true,
    abortController: input.controller,
    ...(effort && { effort }),
  };
}

/** A run on a Claude subscription: Claude's loop, our tools (D-040). */
export async function runClaude(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
  answer: string | undefined,
): Promise<LoopEnd> {
  if (!deps.dataDir)
    throw new AppError(
      "NO_CLAUDE",
      "Claude n’est pas disponible sur ce serveur.",
    );
  const { file, source } = await startRun(deps, job);
  const toolsKey = Object.keys(
    toolsFor(file.header, deps.computers !== undefined),
  ).join(",");
  const session = sessionOf(deps.db, job, { providerId: source.id, toolsKey });
  const base = await cliBase(deps, job, { file, answer });
  const turn: CliTurn = { job, header: file.header, signal };
  const timeZone = threadContext(deps.db, job.threadId).workspace.timezone;
  const attempt = async (resume: string | undefined) => {
    const prompt = cliPrompt(deps.db, {
      ...base,
      seen: resume ? (session?.seenMessageId ?? null) : null,
    });
    const controller = new AbortController();
    const stop = () => controller.abort(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    const writer = createTextWriter(deps, job);
    try {
      const settings = await options(deps, turn, {
        source,
        file,
        prompt,
        controller,
      });
      const messages = query({
        prompt: prompt.text,
        options: { ...settings, ...(resume && { resume }) },
      });
      return await followClaude(
        messages,
        {
          text: (delta) => writer.push(delta),
          tool: (name) => {
            writer.flush();
            reportActivity(deps, job, name);
          },
          rateLimit: (info) => noteClaudeLimit(source.id, info),
          session: (id) =>
            saveSession(deps.db, job, {
              providerId: source.id,
              toolsKey,
              sessionId: id,
              seen: prompt.seen,
            }),
        },
        timeZone,
      );
    } finally {
      signal.removeEventListener("abort", stop);
      writer.flush();
    }
  };
  try {
    const usage = await attempt(session?.sessionId).catch(
      async (error: unknown) => {
        signal.throwIfAborted();
        // A lost session (wiped folder) starts again from a recap.
        if (!session || error instanceof AppError) throw error;
        return attempt(undefined);
      },
    );
    return { status: "done", usage, card: turn.card };
  } catch (error) {
    signal.throwIfAborted();
    throw error;
  }
}
