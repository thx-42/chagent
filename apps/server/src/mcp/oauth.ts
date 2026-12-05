import { randomBytes } from "node:crypto";
import type { McpServer } from "@chagent/shared";
import { auth } from "@modelcontextprotocol/client";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { type OAuthFlow, oauthProvider } from "./oauth-provider.ts";
import { type OAuthStoreDeps, oauthStore } from "./oauth-store.ts";
import { findServer } from "./store.ts";

/** How long a human has to come back from the authorization page. */
const flowTtlMs = 10 * 60 * 1000;

export type McpOAuthDeps = OAuthStoreDeps & {
  db: Database;
  origin: string;
  logger: Pick<Logger, "warn">;
};

type Pending = {
  flow: OAuthFlow;
  workspaceId: string;
  serverName: string;
  userId: string;
  /** The chat card the sign-in was started from, to go back to it. */
  messageId?: string | undefined;
  expiresAt: number;
};

type Context = McpOAuthDeps & { pending: Map<string, Pending> };

function remoteServer(db: Database, workspaceId: string, name: string) {
  const server = findServer(db, workspaceId, name);
  const { config } = server;
  if (config.kind !== "remote" || !config.oauth) {
    throw new AppError("MCP_NO_OAUTH", "mcp:errors.noOauth", {
      params: { name: server.title },
    });
  }
  return { server, config };
}

/** What the authorization page sent the human back with. */
export type Callback = { code: string; issuer?: string | undefined };

/** Runs one step of the SDK's flow; its failures become one clear error. */
async function step(
  context: Context,
  pending: Pick<Pending, "flow" | "workspaceId" | "serverName">,
  back?: Callback,
): Promise<{ server: McpServer; result: "AUTHORIZED" | "REDIRECT" }> {
  const { workspaceId, serverName, flow } = pending;
  const { server, config } = remoteServer(context.db, workspaceId, serverName);
  const provider = oauthProvider({
    deps: context,
    origin: context.origin,
    workspaceId,
    server,
    config,
    flow,
  });
  try {
    const result = await auth(provider, {
      serverUrl: config.url,
      ...(back && { authorizationCode: back.code }),
      ...(back?.issuer !== undefined && { iss: back.issuer }),
    });
    return { server, result };
  } catch (error) {
    // The SDK's message may quote what the server answered: only its kind.
    context.logger.warn(
      {
        server: serverName,
        kind: error instanceof Error ? error.name : "unknown",
      },
      "An MCP authorization failed",
    );
    const registration =
      !config.oauth?.clientId &&
      !oauthStore(context, workspaceId, serverName).client();
    throw new AppError(
      "MCP_OAUTH_FAILED",
      registration ? "mcp:errors.oauthNeedsClient" : "mcp:errors.oauthFailed",
      { params: { name: server.title } },
    );
  }
}

function prune(pending: Map<string, Pending>): void {
  for (const [state, entry] of pending) {
    if (entry.expiresAt < Date.now()) pending.delete(state);
  }
}

/**
 * Starts an authorization; `url` is where to send the human, null when the
 * tokens could be renewed without them.
 */
async function start(
  context: Context,
  input: Omit<Pending, "flow" | "expiresAt">,
): Promise<{ url: string | null }> {
  prune(context.pending);
  const flow: OAuthFlow = { state: randomBytes(24).toString("base64url") };
  const pending = { ...input, flow, expiresAt: Date.now() + flowTtlMs };
  const { server, result } = await step(context, pending);
  if (result === "AUTHORIZED") return { url: null };
  const url = flow.authorizationUrl;
  // A hostile server must not send the browser to a `javascript:` address.
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new AppError("MCP_OAUTH_FAILED", "mcp:errors.oauthFailed", {
      params: { name: server.title },
    });
  }
  context.pending.set(flow.state, pending);
  return { url: url.href };
}

/** The flow a returning human belongs to; each state works once. */
function take(context: Context, state: string, userId: string): Pending {
  prune(context.pending);
  const pending = context.pending.get(state);
  if (!pending || pending.userId !== userId) {
    throw new AppError("MCP_OAUTH_FAILED", "mcp:errors.oauthExpired");
  }
  context.pending.delete(state);
  return pending;
}

export function createMcpOAuth(deps: McpOAuthDeps) {
  const context: Context = { ...deps, pending: new Map() };
  return {
    start: (input: Parameters<typeof start>[1]) => start(context, input),
    take: (state: string, userId: string) => take(context, state, userId),
    /** Exchanges the code a human came back with for tokens. */
    async finish(pending: Pending, back: Callback): Promise<McpServer> {
      return (await step(context, pending, back)).server;
    },
    /** For a connection of a run: only with tokens, never asking a human. */
    providerFor(workspaceId: string, server: McpServer) {
      const { config } = server;
      if (config.kind !== "remote" || !config.oauth) return undefined;
      if (!oauthStore(deps, workspaceId, server.name).tokens()) {
        return undefined;
      }
      return oauthProvider({
        deps,
        origin: deps.origin,
        workspaceId,
        server,
        config,
      });
    },
    forget(workspaceId: string, serverName: string): void {
      const store = oauthStore(deps, workspaceId, serverName);
      store.forget("tokens");
      store.forget("client");
    },
  };
}

export type McpOAuth = ReturnType<typeof createMcpOAuth>;
