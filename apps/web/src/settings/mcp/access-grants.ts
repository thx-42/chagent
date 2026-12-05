import type {
  AgentMcp,
  McpAccessList,
  McpTool,
  ToolPermission,
} from "@chagent/shared";

export type AccessAgent = McpAccessList["agents"][number];

/** The agent's grants with a server given or taken back. */
export function withServer(
  grants: AgentMcp[],
  server: string,
  given: boolean,
): AgentMcp[] {
  const others = grants.filter((grant) => grant.server !== server);
  return given ? [...others, { server }] : others;
}

/** The agent's grants with one tool's permission written down. */
export function withPermission(
  grants: AgentMcp[],
  server: string,
  tool: string,
  permission: ToolPermission,
): AgentMcp[] {
  return grants.map((grant) =>
    grant.server === server
      ? { ...grant, tools: { ...grant.tools, [tool]: permission } }
      : grant,
  );
}

/** What happens today when the agent calls the tool: as authorize() decides. */
export function permissionOf(
  agent: Pick<AccessAgent, "access" | "mcp">,
  server: string,
  tool: Pick<McpTool, "name" | "readOnly">,
): ToolPermission {
  const tools = agent.mcp.find((grant) => grant.server === server)?.tools ?? {};
  const chosen = Object.hasOwn(tools, tool.name) ? tools[tool.name] : undefined;
  if (chosen) return chosen;
  if (tool.readOnly) return "allow";
  return agent.access === "ask" ? "ask" : "allow";
}
