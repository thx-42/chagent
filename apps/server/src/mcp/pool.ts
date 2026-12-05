import type { McpServer, McpTool } from "@chagent/shared";
import type { Client, OAuthClientProvider } from "@modelcontextprotocol/client";
import type { Logger } from "pino";
import type { McpAnswer } from "./confirmation.ts";
import { openConnection } from "./connect.ts";
import type { ProcessTransport } from "./process-transport.ts";
import {
  callDefinition,
  fetchTools,
  type McpCallResult,
  toCallResult,
} from "./results.ts";

export type McpTarget =
  | { workspaceId: string; server: McpServer; computer?: undefined }
  | {
      workspaceId: string;
      server: McpServer;
      computer: { id: () => Promise<string> };
    };

export type McpPoolDeps = {
  resolve: (workspaceId: string, ref: string) => string;
  /** The OAuth tokens of a remote server, when it has some. */
  authProvider?: (
    workspaceId: string,
    server: McpServer,
  ) => OAuthClientProvider | undefined;
  openProcess: (input: {
    computerId: string;
    command: string[];
    env: Record<string, string>;
  }) => ProcessTransport;
  idleMs?: number;
  callTimeoutMs?: number;
  logger: Pick<Logger, "warn">;
};

type Connection = {
  key: string;
  workspaceId: string;
  serverName: string;
  client: Client;
  tools: McpTool[] | undefined;
  busy: number;
  closed: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
};

type Context = {
  deps: McpPoolDeps;
  idleMs: number;
  callTimeoutMs: number;
  connections: Map<string, Connection>;
  opening: Map<string, Promise<Connection>>;
};

const DEFAULT_IDLE_MS = 300_000;
const DEFAULT_CALL_TIMEOUT_MS = 120_000;

function connectionKey(
  workspaceId: string,
  serverName: string,
  computerId: string | undefined,
): string {
  return JSON.stringify([workspaceId, serverName, computerId ?? null]);
}

function keyPrefix(workspaceId: string, serverName: string): string {
  return `${JSON.stringify([workspaceId, serverName]).slice(0, -1)},`;
}

async function computerIdOf(target: McpTarget): Promise<string | undefined> {
  if (target.server.config.kind !== "local") return undefined;
  if (!target.computer) {
    throw new Error("A local MCP target needs a computer.");
  }
  return target.computer.id();
}

function clearIdle(connection: Connection): void {
  if (connection.timer !== undefined) clearTimeout(connection.timer);
  connection.timer = undefined;
}

function evict(context: Context, connection: Connection): void {
  if (context.connections.get(connection.key) === connection) {
    context.connections.delete(connection.key);
  }
  connection.closed = true;
  clearIdle(connection);
}

async function closeConnection(
  context: Context,
  connection: Connection,
): Promise<void> {
  if (connection.closed) return;
  connection.closed = true;
  clearIdle(connection);
  if (context.connections.get(connection.key) === connection) {
    context.connections.delete(connection.key);
  }
  try {
    await connection.client.close();
  } catch {
    context.deps.logger.warn(
      { server: connection.serverName },
      "Closing an MCP connection failed",
    );
  }
}

function scheduleIdle(context: Context, connection: Connection): void {
  clearIdle(connection);
  if (connection.closed || connection.busy > 0) return;
  connection.timer = setTimeout(() => {
    connection.timer = undefined;
    if (connection.busy === 0) void closeConnection(context, connection);
  }, context.idleMs);
  connection.timer.unref();
}

function watch(context: Context, connection: Connection): void {
  connection.client.onclose = () => evict(context, connection);
  connection.client.setNotificationHandler(
    "notifications/tools/list_changed",
    () => {
      connection.tools = undefined;
    },
  );
  scheduleIdle(context, connection);
}

async function startConnection(
  context: Context,
  target: McpTarget,
  computerId: string | undefined,
): Promise<Connection> {
  const opened = await openConnection({
    target,
    deps: context.deps,
    computerId,
  });
  const connection: Connection = {
    key: connectionKey(target.workspaceId, target.server.name, computerId),
    workspaceId: target.workspaceId,
    serverName: target.server.name,
    client: opened.client,
    tools: undefined,
    busy: 0,
    closed: false,
    timer: undefined,
  };
  watch(context, connection);
  return connection;
}

/** One connection per key; a failed opening is not remembered. */
async function getConnection(
  context: Context,
  target: McpTarget,
): Promise<Connection> {
  const computerId = await computerIdOf(target);
  const key = connectionKey(target.workspaceId, target.server.name, computerId);
  const existing = context.connections.get(key);
  if (existing) return existing;
  const pending = context.opening.get(key);
  if (pending) return pending;
  const promise = startConnection(context, target, computerId);
  context.opening.set(key, promise);
  try {
    const connection = await promise;
    context.connections.set(key, connection);
    return connection;
  } finally {
    context.opening.delete(key);
  }
}

function begin(connection: Connection): void {
  clearIdle(connection);
  connection.busy += 1;
}

function end(context: Context, connection: Connection): void {
  connection.busy -= 1;
  if (connection.busy === 0) scheduleIdle(context, connection);
}

async function listToolsOf(
  context: Context,
  target: McpTarget,
): Promise<McpTool[]> {
  const connection = await getConnection(context, target);
  begin(connection);
  try {
    if (!connection.tools) {
      connection.tools = await fetchTools(connection.client);
    }
    return connection.tools;
  } finally {
    end(context, connection);
  }
}

export type McpCallOptions = {
  signal?: AbortSignal;
  /** What a human answered to the server's confirmation of this call. */
  answer?: McpAnswer | undefined;
};

async function callToolOf(
  context: Context,
  target: McpTarget,
  call: { name: string; args: Record<string, unknown> },
  { signal, answer }: McpCallOptions,
): Promise<McpCallResult> {
  const connection = await getConnection(context, target);
  begin(connection);
  try {
    connection.tools ??= await fetchTools(connection.client);
    const result = await connection.client.callTool(
      { name: call.name, arguments: call.args, ...answer },
      {
        timeout: context.callTimeoutMs,
        allowInputRequired: true,
        toolDefinition: callDefinition(connection.tools, call.name),
        ...(signal && { signal }),
      },
    );
    return toCallResult(result);
  } finally {
    end(context, connection);
  }
}

function waitForClose(
  context: Context,
  promise: Promise<Connection>,
): Promise<void> {
  return promise.then(
    (connection) => closeConnection(context, connection),
    () => undefined,
  );
}

async function dropServer(
  context: Context,
  workspaceId: string,
  serverName: string,
): Promise<void> {
  const prefix = keyPrefix(workspaceId, serverName);
  const active = [...context.connections.values()].filter((connection) =>
    connection.key.startsWith(prefix),
  );
  const pending = [...context.opening]
    .filter(([key]) => key.startsWith(prefix))
    .map(([, promise]) => waitForClose(context, promise));
  await Promise.all([
    ...active.map((item) => closeConnection(context, item)),
    ...pending,
  ]);
}

async function closeAll(context: Context): Promise<void> {
  const active = [...context.connections.values()];
  const pending = [...context.opening.values()].map((promise) =>
    waitForClose(context, promise),
  );
  await Promise.all([
    ...active.map((item) => closeConnection(context, item)),
    ...pending,
  ]);
}

/** Connections kept open between calls, one per workspace and server. */
export function createMcpPool(deps: McpPoolDeps) {
  const context: Context = {
    deps,
    idleMs: deps.idleMs ?? DEFAULT_IDLE_MS,
    callTimeoutMs: deps.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS,
    connections: new Map(),
    opening: new Map(),
  };
  return {
    listTools: (target: McpTarget) => listToolsOf(context, target),
    callTool: (
      target: McpTarget,
      name: string,
      args: Record<string, unknown>,
      options: McpCallOptions = {},
    ) => callToolOf(context, target, { name, args }, options),
    drop: (workspaceId: string, serverName: string) =>
      dropServer(context, workspaceId, serverName),
    close: () => closeAll(context),
  };
}

export type McpPool = ReturnType<typeof createMcpPool>;
