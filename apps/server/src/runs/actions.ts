import {
  type AgentHeader,
  delegateToolName,
  isMcpToolName,
} from "@chagent/shared";
import { readAgentFile } from "../agents/agent-store.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import type { McpAnswer, McpConfirmation } from "../mcp/confirmation.ts";
import { authorize, type Verdict } from "../permissions/authorize.ts";
import { publishSkillName, runPublishSkill } from "../skills/publish-skill.ts";
import {
  computerToolActions,
  isComputerTool,
  runComputerTool,
  summarize,
  type ToolOutcome,
} from "./computer-tools.ts";
import { runDelegation } from "./delegate/run.ts";
import { delegateInput } from "./delegate/spec.ts";
import {
  agentFileOf,
  type ExecuteDeps,
  type Job,
  type ToolRequest,
} from "./execute.ts";
import { appendEvent } from "./journal.ts";
import { mcpCallVerdict, resolveMcpCall } from "./mcp-catalog.ts";
import { runMcpTool } from "./mcp-run.ts";
import { planning } from "./plan.ts";
import {
  awaitConfirmation,
  completeCall,
  failCall,
  recordCall,
} from "./tool-calls.ts";
import { plain } from "./tool-outcome.ts";

/** Calls that act: on the computer, through an MCP server, or on the skills. */
export function runsAction(name: string): boolean {
  return (
    isComputerTool(name) ||
    isMcpToolName(name) ||
    name === delegateToolName ||
    name === publishSkillName
  );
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

type Planned = {
  toolName: string;
  input: unknown;
  summary: string;
  verdict: Verdict;
};

const summaryLimit = 200;

function planPublish(
  job: Job,
  header: AgentHeader,
  input: unknown,
  isPlanning: boolean,
): Planned {
  const verdict = authorize({
    actorMemberId: job.agentMemberId,
    targetMemberId: job.agentMemberId,
    action: "skill.publish",
    powers: header,
    planning: isPlanning,
  });
  const name = (input as { name?: unknown } | null)?.name;
  const summary = typeof name === "string" ? name.slice(0, summaryLimit) : "";
  return { toolName: publishSkillName, input, summary, verdict };
}

/** What a call is, and authorize()'s verdict; undefined for no such tool. */
function plan(
  deps: ExecuteDeps,
  job: Job,
  header: AgentHeader,
  call: ToolRequest,
): Planned | undefined {
  const isPlanning = planning(deps.db, job.threadId);
  const { toolName, input } = call;
  if (toolName === delegateToolName) {
    const parsed = delegateInput.safeParse(input);
    if (!parsed.success) return undefined;
    const verdict = authorize({
      actorMemberId: job.agentMemberId,
      targetMemberId: job.agentMemberId,
      action: "task.delegate",
      powers: deps.computers ? header : undefined,
      delegate: parsed.data.provider,
      planning: isPlanning,
    });
    return { toolName, input, summary: parsed.data.task, verdict };
  }
  if (toolName === publishSkillName) {
    return planPublish(job, header, input, isPlanning);
  }
  if (isComputerTool(toolName)) {
    const verdict = authorize({
      actorMemberId: job.agentMemberId,
      targetMemberId: job.agentMemberId,
      action: computerToolActions[toolName],
      powers: deps.computers ? header : undefined,
      planning: isPlanning,
    });
    return { toolName, input, summary: summarize(toolName, input), verdict };
  }
  const resolved = resolveMcpCall(deps.db, { ...job, header }, call);
  if (!resolved) return undefined;
  const { found, args } = resolved;
  const verdict = mcpCallVerdict(found, {
    agentMemberId: job.agentMemberId,
    header,
    planning: isPlanning,
  });
  const text = Object.keys(args).length === 0 ? "" : JSON.stringify(args);
  return {
    toolName: found.name,
    input: args,
    summary: text.slice(0, summaryLimit),
    verdict,
  };
}

/** The run's stop signal, and the delegation a sub-agent calls from. */
type Within = { signal: AbortSignal; parentId?: string | undefined };

/**
 * Records, authorizes and, when allowed, runs one action. Returns undefined
 * when the agent has no such tool.
 */
export async function actOnCall(
  deps: ExecuteDeps,
  job: Job,
  header: AgentHeader,
  call: ToolRequest,
  within: Within,
) {
  if (!runsAction(call.toolName)) return undefined;
  const planned = plan(deps, job, header, call);
  if (!planned) return undefined;
  const row = recordCall(deps.db, {
    runId: job.runId,
    threadId: job.threadId,
    callId: call.toolCallId,
    parentId: within.parentId,
    ...planned,
  });
  toolTouched(deps, job, row.id);
  if (planned.verdict === "allow") {
    const { signal } = within;
    await execute(deps, job, row.id, { ...planned, signal });
  }
  return row;
}

async function perform(
  deps: ExecuteDeps,
  job: Job,
  callRowId: string,
  call: ActionCall,
): Promise<ToolOutcome & { confirmation?: McpConfirmation | undefined }> {
  const locale = workspaceLocale(deps.db, job.workspaceId);
  const { toolName, input, signal } = call;
  // A delegation never waits for a human, so a decision never starts one.
  if (toolName === delegateToolName && signal) {
    return runDelegation(deps, job, { id: callRowId, input, signal });
  }
  if (toolName === publishSkillName) {
    const { dataDir, computers } = deps;
    if (dataDir === undefined) {
      return plain(translate(locale, "skills:model.unavailable"), true);
    }
    return runPublishSkill({ ...job, dataDir, computers }, input, locale);
  }
  if (isMcpToolName(toolName)) {
    const { header } = await readAgentFile(
      agentFileOf(deps.db, job.agentMemberId),
    );
    const { images, ...outcome } = await runMcpTool(deps, job, {
      header,
      call,
      locale,
    });
    deps.mcp?.keepImages(callRowId, images);
    return outcome;
  }
  if (!deps.computers || !isComputerTool(toolName)) {
    throw new AppError("NO_COMPUTER", "runs:errors.noComputer");
  }
  return runComputerTool(
    deps.computers,
    job.agentMemberId,
    { toolName, input },
    locale,
  );
}

type ActionCall = {
  toolName: string;
  input: unknown;
  /** What a human answered to an MCP server's confirmation of this call. */
  answer?: McpAnswer | undefined;
  signal?: AbortSignal | undefined;
};

/**
 * Runs one allowed call; a failure goes back to the agent, not the run. An
 * MCP server may ask a human first: the call then waits again.
 */
export async function execute(
  deps: ExecuteDeps,
  job: Job,
  callRowId: string,
  call: ActionCall,
): Promise<void> {
  try {
    const { confirmation, ...outcome } = await perform(
      deps,
      job,
      callRowId,
      call,
    );
    if (confirmation) awaitConfirmation(deps.db, callRowId, confirmation);
    else completeCall(deps.db, callRowId, outcome);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const locale = workspaceLocale(deps.db, job.workspaceId);
    failCall(
      deps.db,
      callRowId,
      translate(locale, "runs:model.callFailed", { reason }),
    );
  }
  toolTouched(deps, job, callRowId);
}
