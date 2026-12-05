import type { Locale } from "@chagent/shared";
import {
  chiefToolNames,
  createAgentTool,
  retireAgentTool,
  updateAgentTool,
} from "../agents/chief-tools.ts";
import { messageAgentTool } from "../agents/message-agent.ts";
import { guardCall } from "../guard/guard.ts";
import { isImportantLookup } from "../guard/important.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { libraryTool, libraryToolNames } from "../library/library-tools.ts";
import {
  memorySummary,
  memoryTool,
  memoryToolNames,
} from "../memory/memory-tools.ts";
import { moveOutputTool } from "../proactive/move-output-tool.ts";
import { wakeupTool } from "../proactive/wakeup-tool.ts";
import {
  draftWorkflowTool,
  listWorkflowsTool,
  readWorkflowTool,
} from "../proactive/workflow-tools.ts";
import { listSkillsTool, useSkill } from "../skills/use-skill.ts";
import { cut } from "./computer-tools.ts";
import type { ExecuteDeps, Job, ToolRequest } from "./execute.ts";
import type { McpRunTool } from "./mcp-catalog.ts";
import { findTools, findToolsName } from "./mcp-specs.ts";
import {
  callsByModelId,
  completeCall,
  failCall,
  recordCall,
} from "./tool-calls.ts";
import { toolTouched } from "./touched.ts";

export function isLookup(name: string): boolean {
  return [
    "list_skills",
    "use_skill",
    "list_workflows",
    "read_workflow",
    "draft_workflow",
    "message_agent",
    "move_workflow_output",
    "schedule_wakeup",
    ...chiefToolNames,
    ...memoryToolNames,
    ...libraryToolNames,
    findToolsName,
  ].includes(name);
}

/** The word of a lookup its line shows: the skill, or what is searched. */
function summaryOf(input: unknown): string {
  if (typeof input !== "object" || input === null) return "";
  const { name, query, id, to, text, path } = input as {
    path?: unknown;
    text?: unknown;
    name?: unknown;
    query?: unknown;
    id?: unknown;
    to?: unknown;
  };
  const found =
    name ??
    path ??
    text ??
    query ??
    id ??
    (typeof to === "string" ? `@${to}` : to);
  return typeof found === "string" ? found.slice(0, 200) : "";
}

type Where = { deps: ExecuteDeps; job: Job; offered: McpRunTool[] };

type Asked = Pick<ToolRequest, "toolName" | "input">;

async function answer(
  { deps, job, offered }: Where,
  call: Asked,
  locale: Locale,
) {
  if (call.toolName === findToolsName) {
    return { text: findTools(offered, call.input, locale), failed: false };
  }
  const where = { ...deps, ...job };
  if (call.toolName === "list_skills") return listSkillsTool(where);
  if (call.toolName === "list_workflows") return listWorkflowsTool(where);
  if (call.toolName === "read_workflow") {
    return readWorkflowTool(where, call.input);
  }
  if (call.toolName === "create_agent")
    return createAgentTool(where, call.input);
  if (call.toolName === "update_agent")
    return updateAgentTool(where, call.input);
  if (call.toolName === "retire_agent")
    return retireAgentTool(where, call.input);
  if (call.toolName === "schedule_wakeup") return wakeupTool(where, call.input);
  if (libraryToolNames.includes(call.toolName)) {
    return libraryTool(where, call.toolName, call.input);
  }
  if (memoryToolNames.includes(call.toolName)) {
    return memoryTool(where, call.toolName, call.input);
  }
  if (call.toolName === "move_workflow_output") {
    return moveOutputTool(where, call.input);
  }
  if (call.toolName === "message_agent") {
    return messageAgentTool(where, call.input);
  }
  if (call.toolName === "draft_workflow") {
    return draftWorkflowTool(where, call.input);
  }
  return useSkill(where, call.input);
}

/** Runs one of our tools and gives what its line keeps. */
export async function lookupOutcome(where: Where, call: Asked, locale: Locale) {
  const { text, failed } = await answer(where, call, locale);
  return { forModel: text, display: cut(text, locale), exitCode: null, failed };
}

/**
 * One of our own tools: it shows in the conversation like any call, and a
 * resumed run reads the journaled answer. An important one, once outside text
 * has reached the run, first passes the hidden guard (D-094); undefined means
 * it waits for a human.
 */
export async function runLookup(
  where: Where,
  call: ToolRequest,
): Promise<string | undefined> {
  const { deps, job } = where;
  const [known] = callsByModelId(deps.db, job.runId, [call.toolCallId]);
  if (known) return known.resultText ?? undefined;
  const locale = workspaceLocale(deps.db, job.workspaceId);
  const guarded = isImportantLookup(call.toolName)
    ? await guardCall(deps, job, call, { verdict: "allow", locale })
    : { verdict: "allow" as const };
  const row = recordCall(deps.db, {
    runId: job.runId,
    threadId: job.threadId,
    callId: call.toolCallId,
    toolName: call.toolName,
    input: call.input,
    summary: memoryToolNames.includes(call.toolName)
      ? memorySummary({ ...deps, ...job }, call.input)
      : summaryOf(call.input),
    ...guarded,
  });
  toolTouched(deps, job, row.id);
  if (guarded.verdict !== "allow") return row.resultText ?? undefined;
  try {
    const outcome = await lookupOutcome(where, call, locale);
    completeCall(deps.db, row.id, outcome);
    return outcome.forModel;
  } catch (error) {
    failCall(
      deps.db,
      row.id,
      error instanceof Error ? error.name : "unknown error",
    );
    throw error;
  } finally {
    toolTouched(deps, job, row.id);
  }
}
