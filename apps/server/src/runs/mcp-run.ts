import type { AgentHeader, Locale } from "@chagent/shared";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import type { McpUnreachable } from "../mcp/agent-access.ts";
import type { McpCallResult } from "../mcp/results.ts";
import type { ToolOutcome } from "./computer-tools.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { mcpCallVerdict, resolveMcpCall } from "./mcp-catalog.ts";

const forModelLimit = 30_000;
const shownLimit = 8000;

function cut(text: string, limit: number, note: string): string {
  return text.length > limit ? `${text.slice(0, limit)}\n${note}` : text;
}

function outcomeOf(result: McpCallResult, locale: Locale): ToolOutcome {
  const images = result.images.length
    ? translate(locale, "runs:tools.images", { count: result.images.length })
    : "";
  const text = [result.text, images].filter(Boolean).join("\n");
  const note = translate(locale, "runs:tools.outputCut");
  return {
    forModel: cut(text, forModelLimit, note),
    display: cut(text, shownLimit, translate(locale, "runs:tools.truncated")),
    exitCode: null,
    failed: result.isError,
  };
}

/** Calls a server's tool for a recorded, allowed call. */
export async function runMcpTool(
  deps: ExecuteDeps,
  job: Job,
  input: {
    header: AgentHeader;
    call: { toolName: string; input: unknown };
    locale: Locale;
  },
): Promise<ToolOutcome & { images: McpCallResult["images"] }> {
  const agent = { ...job, header: input.header };
  const resolved = resolveMcpCall(deps.db, agent, input.call);
  // The grant may have been taken back while a human was deciding.
  const refused =
    resolved &&
    mcpCallVerdict(resolved.found, { ...agent, planning: false }) === "deny";
  if (!deps.mcp || !resolved || refused) {
    throw new AppError("MCP_TOOL_GONE", "mcp:errors.toolGone", {
      params: { name: input.call.toolName },
    });
  }
  const { found, args } = resolved;
  const result = await deps.mcp.call(agent, {
    server: found.server,
    tool: found.tool.name,
    args,
  });
  return { ...outcomeOf(result, input.locale), images: result.images };
}

/** Told to the model, so it does not look for tools that are missing. */
export function unreachableNote(
  failures: McpUnreachable[],
  locale: Locale,
): string | undefined {
  if (failures.length === 0) return undefined;
  return translate(locale, "runs:prompt.mcpUnreachable", {
    servers: failures.map((failure) => failure.title).join(", "),
  });
}
