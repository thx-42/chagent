import type { Locale } from "@chagent/shared";
import { readAgentFile } from "../agents/agent-store.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { listSkillsTool, useSkill } from "../skills/use-skill.ts";
import { toolTouched } from "./actions.ts";
import { cut } from "./computer-tools.ts";
import {
  agentFileOf,
  type ExecuteDeps,
  type Job,
  type ToolRequest,
} from "./execute.ts";
import type { McpRunTool } from "./mcp-catalog.ts";
import { findTools, findToolsName } from "./mcp-specs.ts";
import { planning } from "./plan.ts";
import {
  callsByModelId,
  completeCall,
  failCall,
  recordCall,
} from "./tool-calls.ts";

export function isLookup(name: string): boolean {
  return ["list_skills", "use_skill", findToolsName].includes(name);
}

/** The word of a lookup its line shows: the skill, or what is searched. */
function summaryOf(input: unknown): string {
  if (typeof input !== "object" || input === null) return "";
  const { name, query } = input as { name?: unknown; query?: unknown };
  const found = name ?? query;
  return typeof found === "string" ? found.slice(0, 200) : "";
}

type Where = { deps: ExecuteDeps; job: Job; offered: McpRunTool[] };

async function answer(
  { deps, job, offered }: Where,
  call: ToolRequest,
  locale: Locale,
) {
  if (call.toolName === findToolsName) {
    return { text: findTools(offered, call.input, locale), failed: false };
  }
  const where = { ...deps, ...job };
  if (call.toolName === "list_skills") return listSkillsTool(where);
  const path = agentFileOf(deps.db, job.agentMemberId);
  const { header } = await readAgentFile(path);
  const reader = {
    ...where,
    header,
    planning: planning(deps.db, job.threadId),
  };
  return useSkill(reader, call.input);
}

/**
 * Reading a skill or searching one's tools: it shows in the conversation like
 * any call. A resumed run reads the journaled answer.
 */
export async function runLookup(
  where: Where,
  call: ToolRequest,
): Promise<string> {
  const { deps, job } = where;
  const [known] = callsByModelId(deps.db, job.runId, [call.toolCallId]);
  if (known && known.resultText !== null) return known.resultText;
  const locale = workspaceLocale(deps.db, job.workspaceId);
  const row = recordCall(deps.db, {
    runId: job.runId,
    threadId: job.threadId,
    callId: call.toolCallId,
    toolName: call.toolName,
    input: call.input,
    summary: summaryOf(call.input),
    verdict: "allow",
  });
  toolTouched(deps, job, row.id);
  try {
    const { text, failed } = await answer(where, call, locale);
    completeCall(deps.db, row.id, {
      forModel: text,
      display: cut(text, locale),
      exitCode: null,
      failed,
    });
    return text;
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
