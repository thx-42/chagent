import {
  type CreateMcpServer,
  createMcpServerSchema,
  type ImportMcpServers,
  importMcpServersSchema,
  mcpServerSchema,
  mcpServersSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { parseMcpImport } from "../mcp/import.ts";
import { addServers, listServers, removeServer } from "../mcp/store.ts";
import type { createVault } from "../vault/vault.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type Vault = ReturnType<typeof createVault>;
type McpContext = Context<SessionEnv>;

function requiredParam(context: McpContext, name: string): string {
  const value = context.req.param(name);
  if (!value) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return value;
}

function memberWorkspace(db: Database, context: McpContext): string {
  const workspaceId = requiredParam(context, "ws");
  requireMember(db, context.var.userId, workspaceId);
  return workspaceId;
}

function list(db: Database, context: McpContext) {
  const workspaceId = memberWorkspace(db, context);
  return context.json(
    mcpServersSchema.parse({ servers: listServers(db, workspaceId) }),
  );
}

function create(
  db: Database,
  vault: Vault,
  context: McpContext,
  input: CreateMcpServer,
) {
  const workspaceId = memberWorkspace(db, context);
  const servers = addServers(db, vault, workspaceId, [input]);
  return context.json(mcpServerSchema.parse(servers[0]), 201);
}

function importServers(
  db: Database,
  vault: Vault,
  context: McpContext,
  input: ImportMcpServers,
) {
  const workspaceId = memberWorkspace(db, context);
  const taken = new Set(listServers(db, workspaceId).map((s) => s.name));
  const servers = addServers(
    db,
    vault,
    workspaceId,
    parseMcpImport(input.text, taken),
  );
  return context.json(mcpServersSchema.parse({ servers }), 201);
}

function remove(db: Database, vault: Vault, context: McpContext) {
  const workspaceId = memberWorkspace(db, context);
  removeServer(db, vault, workspaceId, requiredParam(context, "name"));
  return context.body(null, 204);
}

export function mcpRoutes(db: Database, vault: Vault) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/mcp-servers", (context) => list(db, context))
    .post(
      "/workspaces/:ws/mcp-servers",
      jsonBody(createMcpServerSchema),
      (context) => create(db, vault, context, context.req.valid("json")),
    )
    .post(
      "/workspaces/:ws/mcp-servers/import",
      jsonBody(importMcpServersSchema),
      (context) => importServers(db, vault, context, context.req.valid("json")),
    )
    .delete("/workspaces/:ws/mcp-servers/:name", (context) =>
      remove(db, vault, context),
    );
}
