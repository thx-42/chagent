import type { AgentHeader, Card, RunUsage } from "@chagent/shared";
import type { ModelMessage, ToolResultPart } from "ai";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { authorize } from "../permissions/authorize.ts";
import { workspaceSkills } from "../skills/use-skill.ts";
import {
  type ComputerToolName,
  computerToolActions,
  isComputerTool,
  runComputerTool,
  summarize,
} from "./computer-tools.ts";
import {
  type ExecuteDeps,
  type Job,
  prepare,
  type Step,
  streamStep,
  type ToolRequest,
} from "./execute.ts";
import { appendEvent } from "./journal.ts";
import { mentionedExtras } from "./mentioned.ts";
import { loadSteps, pauseRun, postText, saveSteps } from "./pause.ts";
import { planning } from "./plan.ts";
import { buildPrompt } from "./prompt.ts";
import { firstCard, openCalls, ownResults } from "./step-results.ts";
import {
  callsByModelId,
  completeCall,
  failCall,
  recordCall,
} from "./tool-calls.ts";
import { askUserInput } from "./tools.ts";

export type LoopEnd =
  | { status: "done"; usage: RunUsage | undefined; card?: Card | undefined }
  | { status: "waiting" };

const maxSteps = 30;

type Prepared = Awaited<ReturnType<typeof prepare>>;

function addUsage(
  total: RunUsage | undefined,
  more: RunUsage | undefined,
): RunUsage | undefined {
  if (!more) return total;
  const sum = (a?: number, b?: number) =>
    a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0);
  const input = sum(total?.inputTokens, more.inputTokens);
  const output = sum(total?.outputTokens, more.outputTokens);
  return {
    ...(input !== undefined && { inputTokens: input }),
    ...(output !== undefined && { outputTokens: output }),
  };
}

/** Tells the browsers a tool line changed. */
export function toolTouched(deps: ExecuteDeps, job: Job, toolCallId: string) {
  appendEvent(deps.db, job.workspaceId, "tool.updated", {
    runId: job.runId,
    threadId: job.threadId,
    toolCallId,
  });
  deps.notify(job.workspaceId);
}

/** Records, authorizes and, when allowed, runs one computer call. */
export async function actOnCall(
  deps: ExecuteDeps,
  job: Job,
  header: AgentHeader,
  call: ToolRequest & { toolName: ComputerToolName },
) {
  const { computers, db } = deps;
  const { toolName } = call;
  const verdict = authorize({
    actorMemberId: job.agentMemberId,
    targetMemberId: job.agentMemberId,
    action: computerToolActions[toolName],
    powers: computers ? header : undefined,
    planning: planning(db, job.threadId),
  });
  const row = recordCall(db, {
    runId: job.runId,
    threadId: job.threadId,
    callId: call.toolCallId,
    toolName,
    input: call.input,
    summary: summarize(toolName, call.input),
    verdict,
  });
  toolTouched(deps, job, row.id);
  if (verdict === "allow") await execute(deps, job, row.id, call);
  return row;
}

/** Records, authorizes and runs the computer calls of a step. */
async function actOn(
  deps: ExecuteDeps,
  job: Job,
  prepared: Prepared,
  calls: ToolRequest[],
): Promise<void> {
  for (const call of calls) {
    if (!isComputerTool(call.toolName)) continue;
    const toolName: ComputerToolName = call.toolName;
    await actOnCall(deps, job, prepared.file.header, { ...call, toolName });
  }
}

/** Runs one allowed call; a failure goes back to the agent, not the run. */
export async function execute(
  deps: ExecuteDeps,
  job: Job,
  callRowId: string,
  call: { toolName: string; input: unknown },
): Promise<void> {
  const { computers, db } = deps;
  const agentId = job.agentMemberId;
  const locale = workspaceLocale(db, job.workspaceId);
  try {
    if (!computers || !isComputerTool(call.toolName)) {
      throw new AppError("NO_COMPUTER", "runs:errors.noComputer");
    }
    const toolName: ComputerToolName = call.toolName;
    completeCall(
      db,
      callRowId,
      await runComputerTool(computers, agentId, { ...call, toolName }, locale),
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    failCall(
      db,
      callRowId,
      translate(workspaceLocale(db, job.workspaceId), "runs:model.callFailed", {
        reason,
      }),
    );
  }
  toolTouched(deps, job, callRowId);
}

const agentOf = (job: Job, prepared: Prepared) => ({
  memberId: job.agentMemberId,
  appearance: prepared.file.header.appearance,
});

/**
 * The results of the last step's calls, once all are settled; undefined while
 * a human still has to allow a call or answer a question.
 */
async function settle(
  deps: ExecuteDeps,
  job: Job,
  input: { prepared: Prepared; steps: ModelMessage[]; answer?: string },
): Promise<ModelMessage | undefined> {
  const { prepared, steps, answer } = input;
  const open = openCalls(steps);
  const own = await ownResults(deps, job, steps, agentOf(job, prepared));
  const rows = callsByModelId(
    deps.db,
    job.runId,
    open.map((call) => call.toolCallId),
  );
  const content: ToolResultPart[] = [];
  for (const call of open) {
    const row = rows.find((candidate) => candidate.callId === call.toolCallId);
    const value =
      call.toolName === "ask_user"
        ? answer
        : (own.get(call.toolCallId) ?? row?.resultText ?? undefined);
    if (value === undefined) return undefined;
    content.push({
      type: "tool-result",
      toolCallId: call.toolCallId,
      toolName: call.toolName,
      output: { type: "text", value },
    });
  }
  return { role: "tool", content };
}

/** Pauses on the first question asked, or on a call that needs a decision. */
function pause(deps: ExecuteDeps, job: Job, step: Step): LoopEnd {
  const asked = step.calls.find((call) => call.toolName === "ask_user");
  const question = askUserInput.safeParse(asked?.input);
  if (!question.success) {
    pauseRun(deps.db, job);
    return { status: "waiting" };
  }
  const { options = [], multiple = false } = question.data;
  pauseRun(deps.db, job, {
    question: question.data.question,
    ...(options.length > 0 && {
      card: {
        kind: "choices",
        question: question.data.question,
        options,
        multiple,
      },
    }),
  });
  return { status: "waiting" };
}

/**
 * Runs or resumes a run: model steps, tool calls and their results, until the
 * agent answers, asks, or a call waits for a human. `answer` replies to the
 * question the run was waiting on.
 */
export async function runLoop(
  deps: ExecuteDeps,
  job: Job,
  signal: AbortSignal,
  answer?: string,
): Promise<LoopEnd> {
  const prepared = await prepare(deps, job);
  const skills = await workspaceSkills({ ...deps, ...job });
  const extras = await mentionedExtras({ ...deps, ...job }, job.threadId);
  let steps = loadSteps(deps.db, job.runId);
  let usage: RunUsage | undefined;
  // An interface shown beside other calls still ends up under the message.
  // A resumed run keeps the one it showed before waiting.
  let card: Card | undefined = firstCard(steps, agentOf(job, prepared))?.card;
  for (let index = 0; index < maxSteps; index += 1) {
    if (openCalls(steps).length > 0) {
      const results = await settle(deps, job, {
        prepared,
        steps,
        ...(index === 0 && answer !== undefined && { answer }),
      });
      if (!results) {
        pauseRun(deps.db, job);
        return { status: "waiting" };
      }
      steps = [...steps, results];
      saveSteps(deps.db, job.runId, steps);
    }
    const prompt = buildPrompt(deps.db, {
      ...job,
      file: prepared.file,
      steps,
      skills,
      extras,
    });
    const step = await streamStep(deps, job, { prepared, prompt, signal });
    usage = addUsage(usage, step.usage);
    card ??= step.card;
    if (step.calls.length === 0) return { status: "done", usage, card };
    steps = [...steps, ...step.messages];
    saveSteps(deps.db, job.runId, steps);
    // A question keeps the words before it in its own message.
    if (step.calls.some((call) => isComputerTool(call.toolName))) {
      postText(deps.db, job);
    }
    await actOn(deps, job, prepared, step.calls);
    signal.throwIfAborted();
    const results = await settle(deps, job, { prepared, steps });
    if (!results) return pause(deps, job, step);
  }
  throw new AppError("RUN_TOO_LONG", "runs:errors.tooLong", {
    params: { maxSteps },
  });
}
