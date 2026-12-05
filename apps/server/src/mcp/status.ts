import type { McpServer, McpServerStatus } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { mcpServer } from "../db/mcp-schema.ts";
import { AppError } from "../errors.ts";
import { formatVaultRef } from "../vault/refs.ts";
import type { createVault } from "../vault/vault.ts";
import { secretPrefix } from "./import.ts";
import { findServer, listServers } from "./store.ts";

type Vault = ReturnType<typeof createVault>;

function hasTokens(vault: Vault, workspaceId: string, name: string): boolean {
  try {
    vault.resolve(
      workspaceId,
      formatVaultRef(`${secretPrefix(name)}oauth-tokens`),
    );
    return true;
  } catch (error) {
    if (error instanceof AppError && error.code === "SECRET_NOT_FOUND") {
      return false;
    }
    throw error;
  }
}

function stateOf(
  server: McpServer,
  row: { error: string | null; tools: unknown } | undefined,
  connected: boolean,
): McpServerStatus["state"] {
  const oauth = server.config.kind === "remote" && server.config.oauth;
  if (oauth && !connected) return "connect";
  if (row?.error === "MCP_UNAUTHORIZED") return "connect";
  if (row?.error) return "error";
  return row?.tools ? "connected" : "unchecked";
}

function withStatus(
  db: Database,
  vault: Vault,
  workspaceId: string,
  server: McpServer,
): McpServerStatus {
  const row = db
    .select({ error: mcpServer.error, tools: mcpServer.tools })
    .from(mcpServer)
    .where(
      and(
        eq(mcpServer.workspaceId, workspaceId),
        eq(mcpServer.name, server.name),
      ),
    )
    .get();
  const oauth = server.config.kind === "remote" && server.config.oauth;
  const connected =
    Boolean(oauth) && hasTokens(vault, workspaceId, server.name);
  return {
    ...server,
    state: stateOf(server, row, connected),
    tools: row?.tools ?? [],
  };
}

/** A server as the settings show it: its state and the tools last seen. */
export function serverStatus(
  db: Database,
  vault: Vault,
  workspaceId: string,
  name: string,
): McpServerStatus {
  const server = findServer(db, workspaceId, name);
  return withStatus(db, vault, workspaceId, server);
}

export function serverStatuses(
  db: Database,
  vault: Vault,
  workspaceId: string,
): McpServerStatus[] {
  return listServers(db, workspaceId).map((server) =>
    withStatus(db, vault, workspaceId, server),
  );
}
