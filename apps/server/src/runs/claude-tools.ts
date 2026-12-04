import { randomUUID } from "node:crypto";
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { type CliTurn, runCliTool } from "./bridge.ts";
import type { ExecuteDeps } from "./execute.ts";
import { toolsFor } from "./tools.ts";

/** The MCP server name: Claude sees our tools as `mcp__chagent__<name>`. */
export const claudeServerName = "chagent";

/** Our tools, served in process to the Claude CLI (D-040). */
export function claudeToolServer(deps: ExecuteDeps, turn: CliTurn) {
  const tools = Object.entries(
    toolsFor(
      turn.header,
      deps.computers !== undefined,
      workspaceLocale(deps.db, turn.job.workspaceId),
    ),
  ).map(([name, spec]) => {
    const schema: z.ZodType = spec.inputSchema;
    const shape = schema instanceof z.ZodObject ? schema.shape : {};
    return tool(name, spec.description, shape, async (args) => {
      const text = await runCliTool(deps, turn, {
        callId: randomUUID(),
        toolName: name,
        input: args,
      });
      return { content: [{ type: "text", text }] };
    });
  });
  return createSdkMcpServer({
    name: claudeServerName,
    version: "1.0.0",
    tools,
  });
}
