import type { AgentHeader, McpServer, McpTool } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { mcpServer } from "../db/mcp-schema.ts";
import { AppError } from "../errors.ts";
import type { SecretRegistry } from "../secret-registry.ts";
import type { createVault } from "../vault/vault.ts";
import { createMcpPool, type McpPoolDeps, type McpTarget } from "./pool.ts";
import type { McpCallResult } from "./results.ts";
import { listServers } from "./store.ts";

/** A local server's tool list is read again after a day. */
const localListTtlMs = 24 * 60 * 60 * 1000;

export type McpAccessDeps = {
  db: Database;
  vault: ReturnType<typeof createVault>;
  registry: SecretRegistry;
  logger: Pick<Logger, "warn">;
  /** Absent without a spawner: local servers are then unavailable. */
  computers?:
    | {
        computerOf(agentMemberId: string): Promise<string>;
        openProcess: McpPoolDeps["openProcess"];
      }
    | undefined;
  idleMs?: number;
};

export type McpAgent = {
  workspaceId: string;
  agentMemberId: string;
  header: AgentHeader;
};

export type McpUnreachable = { title: string; code: string };

type Context = McpAccessDeps & {
  pool: ReturnType<typeof createMcpPool>;
};

function targetOf(
  context: Context,
  agent: McpAgent,
  server: McpServer,
): McpTarget {
  const { workspaceId, agentMemberId } = agent;
  if (server.config.kind === "remote") return { workspaceId, server };
  const { computers } = context;
  if (!computers || agent.header.computer !== true) {
    throw new AppError("NO_COMPUTER", "runs:errors.noComputer");
  }
  return {
    workspaceId,
    server,
    computer: { id: () => computers.computerOf(agentMemberId) },
  };
}

function record(
  db: Database,
  server: McpServer,
  outcome: { tools: McpTool[] } | { error: string },
): void {
  db.update(mcpServer)
    .set({
      ...("tools" in outcome
        ? { tools: outcome.tools, error: null }
        : { error: outcome.error }),
      checkedAt: new Date(),
    })
    .where(eq(mcpServer.id, server.id))
    .run();
}

function isFresh(db: Database, server: McpServer): boolean {
  const row = db
    .select({
      tools: mcpServer.tools,
      error: mcpServer.error,
      checkedAt: mcpServer.checkedAt,
    })
    .from(mcpServer)
    .where(and(eq(mcpServer.id, server.id)))
    .get();
  if (!row?.tools || row.error !== null || !row.checkedAt) return false;
  return Date.now() - row.checkedAt.getTime() < localListTtlMs;
}

/** Connects and remembers the server's tools; returns the failure, if any. */
async function check(
  context: Context,
  agent: McpAgent,
  server: McpServer,
): Promise<McpUnreachable | undefined> {
  try {
    const tools = await context.pool.listTools(
      targetOf(context, agent, server),
    );
    record(context.db, server, { tools });
    return undefined;
  } catch (error) {
    const code = error instanceof AppError ? error.code : "MCP_UNREACHABLE";
    context.logger.warn(
      { server: server.name, code },
      "An agent's MCP server could not be reached",
    );
    record(context.db, server, { error: code });
    return { title: server.title, code };
  }
}

/**
 * Before a run: reads the tools of the agent's servers. A local server whose
 * list is known is not started, nor its computer, until a tool is called.
 */
async function refresh(
  context: Context,
  agent: McpAgent,
): Promise<McpUnreachable[]> {
  const granted = new Set(agent.header.mcp?.map((grant) => grant.server));
  if (granted.size === 0) return [];
  const wanted = listServers(context.db, agent.workspaceId).filter(
    (server) =>
      granted.has(server.name) &&
      !(server.config.kind === "local" && isFresh(context.db, server)),
  );
  const failures = await Promise.all(
    wanted.map((server) => check(context, agent, server)),
  );
  return failures.filter((failure) => failure !== undefined);
}

async function call(
  context: Context,
  agent: McpAgent,
  input: { server: McpServer; tool: string; args: Record<string, unknown> },
): Promise<McpCallResult> {
  const target = targetOf(context, agent, input.server);
  const result = await context.pool.callTool(target, input.tool, input.args);
  // A server must never give a secret of the vault back to a model.
  return { ...result, text: context.registry.mask(result.text) };
}

/** The MCP servers of a workspace, as agents use them. */
export function createMcpAccess(deps: McpAccessDeps) {
  const pool = createMcpPool({
    resolve: (workspaceId, ref) => deps.vault.resolve(workspaceId, ref),
    openProcess: (input) => {
      if (!deps.computers) {
        throw new AppError("NO_COMPUTER", "runs:errors.noComputer");
      }
      return deps.computers.openProcess(input);
    },
    logger: deps.logger,
    ...(deps.idleMs !== undefined && { idleMs: deps.idleMs }),
  });
  const context: Context = { ...deps, pool };
  /** Images of a result, until the engine that made the call takes them. */
  const images = new Map<string, McpCallResult["images"]>();
  return {
    refresh: (agent: McpAgent) => refresh(context, agent),
    call: (agent: McpAgent, input: Parameters<typeof call>[2]) =>
      call(context, agent, input),
    keepImages(callId: string, list: McpCallResult["images"]): void {
      if (list.length > 0) images.set(callId, list);
    },
    takeImages(callId: string): McpCallResult["images"] {
      const list = images.get(callId) ?? [];
      images.delete(callId);
      return list;
    },
    /** A server was removed or changed: its connections end. */
    drop: (workspaceId: string, name: string) => pool.drop(workspaceId, name),
    close: () => pool.close(),
  };
}

export type McpAccess = ReturnType<typeof createMcpAccess>;
