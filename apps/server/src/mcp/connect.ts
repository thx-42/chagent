import { createRequire } from "node:module";
import type {
  McpLocalConfig,
  McpRemoteConfig,
  McpServer,
} from "@chagent/shared";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { Logger } from "pino";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { substituteVaultRefs } from "../vault/substitute.ts";
import type { McpPoolDeps, McpTarget } from "./pool.ts";
import type { ProcessTransport } from "./process-transport.ts";

/** A local server such as an `npx -y` one may take a while to start. */
const LOCAL_CONNECT_TIMEOUT_MS = 120_000;

const packageJsonSchema = z.object({ version: z.string().optional() });

export type OpenedConnection = {
  client: Client;
  transport: Transport;
};

/** Opens the client and transport a pool connection talks through. */
export async function openConnection(input: {
  target: McpTarget;
  deps: McpPoolDeps;
  computerId: string | undefined;
}): Promise<OpenedConnection> {
  const { target, deps, computerId } = input;
  const config = target.server.config;
  if (config.kind === "remote") return openRemote(target, deps, config);
  if (computerId === undefined) {
    throw new Error("A local MCP server needs the id of its computer.");
  }
  return openLocal(target, deps, config, computerId);
}

function readVersion(): string {
  const file: unknown = createRequire(import.meta.url)("../../package.json");
  return packageJsonSchema.parse(file).version ?? "0.0.0";
}

const version = readVersion();

function createClient(): Client {
  return new Client({ name: "chagent", version });
}

/** Every value returned by the vault, to scrub it from logs. */
function resolvedValues(
  workspaceId: string,
  values: Record<string, string>,
  deps: McpPoolDeps,
  secrets: Set<string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      substituteVaultRefs(value, (ref) => {
        const secret = deps.resolve(workspaceId, ref);
        secrets.add(secret);
        return secret;
      }),
    ]),
  );
}

function isUnauthorized(error: unknown): boolean {
  if (error instanceof UnauthorizedError) return true;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 401
  );
}

function unauthorized(name: string): AppError {
  return new AppError("MCP_UNAUTHORIZED", "mcp:errors.unauthorized", {
    params: { name },
  });
}

function unreachable(name: string): AppError {
  return new AppError("MCP_UNREACHABLE", "mcp:errors.unreachable", {
    params: { name },
  });
}

async function closeFailed(
  client: Client,
  serverName: string,
  logger: Pick<Logger, "warn">,
): Promise<void> {
  try {
    await client.close();
  } catch {
    // The error may carry the URL or a header: say only what is safe.
    logger.warn(
      { server: serverName },
      "Closing a failed MCP connection failed",
    );
  }
}

async function openRemoteAttempt(
  serverName: string,
  logger: Pick<Logger, "warn">,
  make: () => Transport,
): Promise<OpenedConnection> {
  const transport = make();
  const client = createClient();
  try {
    await client.connect(transport);
    return { client, transport };
  } catch (error) {
    await closeFailed(client, serverName, logger);
    throw error;
  }
}

async function openRemote(
  target: McpTarget,
  deps: McpPoolDeps,
  config: McpRemoteConfig,
): Promise<OpenedConnection> {
  const name = target.server.name;
  const secrets = new Set<string>();
  const headers = resolvedValues(
    target.workspaceId,
    config.headers,
    deps,
    secrets,
  );
  const url = new URL(config.url);
  const authProvider = deps.authProvider?.(target.workspaceId, target.server);
  const options = {
    requestInit: { headers },
    ...(authProvider && { authProvider }),
  };
  try {
    return await openRemoteAttempt(
      name,
      deps.logger,
      () => new StreamableHTTPClientTransport(url, options),
    );
  } catch (error) {
    if (isUnauthorized(error)) throw unauthorized(name);
  }
  try {
    return await openRemoteAttempt(
      name,
      deps.logger,
      () => new SSEClientTransport(url, options),
    );
  } catch (error) {
    if (isUnauthorized(error)) throw unauthorized(name);
    throw unreachable(name);
  }
}

function sanitize(text: string, secrets: Set<string>): string {
  const values = [...secrets].filter((value) => value !== "");
  values.sort((left, right) => right.length - left.length);
  return values.reduce((safe, value) => safe.split(value).join("***"), text);
}

function logProcessFailure(
  transport: ProcessTransport,
  secrets: Set<string>,
  server: McpServer,
  logger: Pick<Logger, "warn">,
): void {
  const tail = sanitize(transport.errorTail, secrets).trim();
  if (!tail) return;
  logger.warn(
    { server: server.name, errorTail: tail },
    "MCP server process failed to start",
  );
}

/** Fails a connection attempt that takes longer than `timeoutMs`. */
async function connectWithin(
  client: Client,
  transport: Transport,
  timeoutMs: number,
  logger: Pick<Logger, "warn">,
): Promise<void> {
  const connecting = client.connect(transport);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      void transport.close().catch(() => {
        logger.warn("Closing a timed-out MCP transport failed");
      });
      reject(new Error("The MCP connection timed out."));
    }, timeoutMs);
    timer.unref();
  });
  try {
    await Promise.race([connecting, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

async function openLocal(
  target: McpTarget,
  deps: McpPoolDeps,
  config: McpLocalConfig,
  computerId: string,
): Promise<OpenedConnection> {
  const secrets = new Set<string>();
  const env = resolvedValues(target.workspaceId, config.env, deps, secrets);
  const transport = deps.openProcess({
    computerId,
    command: [config.command, ...config.args],
    env,
  });
  const client = createClient();
  try {
    await connectWithin(
      client,
      transport,
      LOCAL_CONNECT_TIMEOUT_MS,
      deps.logger,
    );
    return { client, transport };
  } catch {
    await closeFailed(client, target.server.name, deps.logger);
    logProcessFailure(transport, secrets, target.server, deps.logger);
    throw unreachable(target.server.name);
  }
}
