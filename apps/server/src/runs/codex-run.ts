import type { AgentFile } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import type { CodexLink, CodexPool } from "../providers/codex/pool.ts";
import type { CliTurn } from "./bridge.ts";
import { cliBase } from "./cli-base.ts";
import { cliPrompt, interruptedNote } from "./cli-prompt.ts";
import { saveSession, sessionOf } from "./cli-session.ts";
import type { CodexTurnError } from "./codex-turn.ts";
import { runCodexTurn } from "./codex-turn.ts";
import { effortFor } from "./effort.ts";
import { type ExecuteDeps, type Job, startRun } from "./execute.ts";
import type { LoopEnd } from "./loop.ts";
import { threadContext } from "./prompt.ts";
import { cliToolSpecs } from "./tools.ts";

const threadOpened = z.object({ thread: z.object({ id: z.string() }) });

type Opened = {
  threadId: string;
  toolsKey: string;
  prompt: ReturnType<typeof cliPrompt>;
};

/**
 * Resumes the agent's Codex thread for this conversation, or starts one with
 * a recap of the thread when it is new or lost (D-037).
 */
async function openThread(
  deps: ExecuteDeps,
  job: Job,
  link: CodexLink,
  input: { file: AgentFile; providerId: string; answer: string | undefined },
): Promise<Opened> {
  const { file, providerId, answer } = input;
  const tools = cliToolSpecs(file.header, deps.computers !== undefined);
  // A thread keeps what it was opened with: "direct" replaces the sessions
  // opened while Codex's own tools were still offered (D-055).
  const toolsKey = ["direct", ...tools.map((tool) => tool.name)].join(",");
  const base = await cliBase(deps, job, { file, answer });
  const settings = {
    model: file.header.model,
    cwd: link.workDir,
    approvalPolicy: "on-request",
    sandbox: "read-only",
  };
  const session = sessionOf(deps.db, job, { providerId, toolsKey });
  if (session) {
    const prompt = cliPrompt(deps.db, { ...base, seen: session.seenMessageId });
    // A refused resume (wiped folder, other machine) means a lost session.
    const resumed = await link.rpc
      .request(
        "thread/resume",
        {
          threadId: session.sessionId,
          ...settings,
          developerInstructions: prompt.instructions,
        },
        threadOpened,
      )
      .catch(() => undefined);
    // A lost session starts again from a recap.
    if (resumed) return { threadId: resumed.thread.id, toolsKey, prompt };
  }
  const prompt = cliPrompt(deps.db, { ...base, seen: null });
  const started = await link.rpc.request(
    "thread/start",
    {
      ...settings,
      developerInstructions: prompt.instructions,
      // Codex writes nothing of a temporary conversation to disk.
      ...(threadContext(deps.db, job.threadId).thread.temporary && {
        ephemeral: true,
      }),
      dynamicTools: tools.map((spec) => ({ type: "function", ...spec })),
    },
    threadOpened,
  );
  return { threadId: started.thread.id, toolsKey, prompt };
}

const quotaErrors = new Set(["usageLimitExceeded", "rateLimitExceeded"]);

/** The error a failed turn ends the run with; quota errors say when to retry. */
function turnFailure(pool: CodexPool, providerId: string, timeZone: string) {
  return (error: CodexTurnError | null, fallback?: string): AppError => {
    const info = error?.codexErrorInfo;
    if (typeof info === "string" && quotaErrors.has(info)) {
      const quotas = pool.quotas(providerId);
      const full = [quotas?.primary, quotas?.secondary].find(
        (window) => window && window.usedPercent >= 100 && window.resetsAt,
      );
      const time = full?.resetsAt
        ? ` ; remise à zéro le ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(full.resetsAt))}`
        : "";
      return new AppError(
        "QUOTA_REACHED",
        `Quota ChatGPT atteint${time}. Relancez plus tard, ou passez l’agent sur un autre modèle.`,
      );
    }
    const detail = error?.message ?? fallback ?? "raison inconnue";
    return new AppError("CODEX_TURN_FAILED", `Codex a échoué : ${detail}`);
  };
}

/** A run on a ChatGPT subscription: Codex's loop, our tools (D-041). */
export async function runCodex(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
  answer: string | undefined,
): Promise<LoopEnd> {
  const pool = deps.codex;
  if (!pool) {
    throw new AppError(
      "NO_CODEX",
      "Codex n’est pas disponible sur ce serveur.",
    );
  }
  const { file, source } = await startRun(deps, job);
  const link = await pool.acquire(source.id);
  try {
    const opened = await openThread(deps, job, link, {
      file,
      providerId: source.id,
      answer,
    });
    // A temporary conversation is never resumed: it starts from a recap.
    if (!threadContext(deps.db, job.threadId).thread.temporary) {
      saveSession(deps.db, job, {
        providerId: source.id,
        toolsKey: opened.toolsKey,
        sessionId: opened.threadId,
        seen: opened.prompt.seen,
      });
    }
    const turn: CliTurn = { job, header: file.header, signal };
    const text = opened.prompt.text;
    const effort = effortFor(file.header, [{ role: "user", content: text }]);
    const timeZone = threadContext(deps.db, job.threadId).workspace.timezone;
    const usage = await runCodexTurn(
      deps,
      turn,
      link,
      { threadId: opened.threadId, text, effort },
      turnFailure(pool, source.id, timeZone),
    );
    return { status: "done", usage, card: turn.card };
  } finally {
    link.release();
  }
}
