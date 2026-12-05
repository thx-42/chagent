import { type Options, query } from "@anthropic-ai/claude-agent-sdk";
import { AppError } from "../errors.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { noteClaudeLimit } from "../providers/claude/quotas.ts";
import type { CliTurn } from "./bridge.ts";
import { claudeOptions } from "./claude-options.ts";
import { followClaude } from "./claude-stream.ts";
import { claudeToolServer, claudeTurnTools } from "./claude-tools.ts";
import { cliBase } from "./cli-base.ts";
import { cliPrompt } from "./cli-prompt.ts";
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

/** One turn of Claude; a temporary one writes nothing to disk. */
function ask(
  prompt: string,
  settings: Options,
  turn: { resume: string | undefined; temporary: boolean },
) {
  const { resume, temporary } = turn;
  return query({
    prompt,
    options: {
      ...settings,
      ...(resume && { resume }),
      ...(temporary && { persistSession: false }),
    },
  });
}

/** A run on a Claude subscription: Claude's loop, our tools (D-040). */
export async function runClaude(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
  answer: string | undefined,
): Promise<LoopEnd> {
  if (!deps.dataDir) throw new AppError("NO_CLAUDE", "runs:errors.noClaude");
  const { file, source, mcp } = await startRun(deps, job);
  const turn: CliTurn = { job, header: file.header, mcp: mcp.offered, signal };
  const toolsKey = Object.keys(claudeTurnTools(deps, turn)).join(",");
  const session = sessionOf(deps.db, job, { providerId: source.id, toolsKey });
  const base = await cliBase(deps, job, { file, answer, mcp });
  const { workspace, thread } = threadContext(deps.db, job.threadId);
  const { timezone: timeZone } = workspace;
  const { temporary } = thread;
  // A temporary conversation leaves no session to resume.
  const remember = (kept: { sessionId: string; seen: string | null }) => {
    if (temporary) return;
    saveSession(deps.db, job, { providerId: source.id, toolsKey, ...kept });
  };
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
      const settings = await claudeOptions(deps, {
        source,
        model: file.header.model,
        effort: effortFor(file.header, [
          { role: "user", content: prompt.text },
        ]),
        instructions: prompt.instructions,
        tools: claudeToolServer(deps, turn),
        controller,
        locale: workspaceLocale(deps.db, job.workspaceId),
      });
      const messages = ask(prompt.text, settings, { resume, temporary });
      return await followClaude(
        messages,
        {
          text: (delta) => writer.push(delta),
          tool: (name) => {
            writer.flush();
            reportActivity(deps, job, name);
          },
          rateLimit: (info) => noteClaudeLimit(source.id, info),
          session: (id) => remember({ sessionId: id, seen: prompt.seen }),
        },
        timeZone,
        workspaceLocale(deps.db, job.workspaceId),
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
