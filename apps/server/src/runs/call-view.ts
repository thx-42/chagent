import {
  isMcpToolName,
  type McpServerStatus,
  type ToolCall,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { provider } from "../db/schema.ts";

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

/** The workspace's providers, as a delegation names them. */
export function providerTargets(db: Database, workspaceId: string) {
  return db
    .select({ name: provider.name, preset: provider.preset })
    .from(provider)
    .where(eq(provider.workspaceId, workspaceId))
    .all();
}

/** Who a task was handed to: the provider, and its preset for its brand. */
export function delegateSource(
  input: unknown,
  targets: ReturnType<typeof providerTargets>,
): ToolCall["source"] {
  const named = (input as { provider?: unknown } | null)?.provider;
  const target = targets.find((entry) => entry.name === named);
  return target && { server: target.preset, title: target.name };
}
