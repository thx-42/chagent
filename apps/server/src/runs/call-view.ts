import {
  isMcpToolName,
  type McpServerStatus,
  type ToolCall,
} from "@chagent/shared";

/** Beyond this, an argument is cut in what the conversation shows. */
const shownLength = 600;

function cutValue(value: unknown): unknown {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text === undefined || text.length <= shownLength) return value;
  return `${text.slice(0, shownLength)}…`;
}

/** The arguments of a call, as its line and approval show them. */
export function shownInput(input: unknown): ToolCall["input"] {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, cutValue(value)]),
  );
}

type Server = Pick<McpServerStatus, "name" | "title" | "tools">;

/** The server an MCP call went to, by the names a human knows. */
export function sourceOf(
  toolName: string,
  servers: Server[],
): ToolCall["source"] {
  if (!isMcpToolName(toolName)) return undefined;
  const [name = "", ...rest] = toolName.split("__");
  const server = servers.find((entry) => entry.name === name);
  if (!server) return undefined;
  const tool = server.tools.find((entry) => entry.name === rest.join("__"));
  return {
    server: name,
    title: server.title,
    ...(tool?.title !== undefined && { tool: tool.title }),
  };
}
