import type { McpServerConfig, McpTool } from "@chagent/shared";
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { workspace } from "./schema.ts";

/** An MCP server a workspace configured; its secrets stay as `{{vault:name}}` references. */
export const mcpServer = sqliteTable(
  "mcp_server",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title").notNull(),
    config: text("config_json", { mode: "json" })
      .$type<McpServerConfig>()
      .notNull(),
    /** The tools seen at the last connection; null before the first one. */
    tools: text("tools_json", { mode: "json" }).$type<McpTool[]>(),
    /** Error code of the last connection, when it failed. */
    error: text("error"),
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("mcp_server_name_index").on(t.workspaceId, t.name)],
);

/** Local copy of the official MCP registry, synced once a day. */
export const mcpRegistry = sqliteTable("mcp_registry", {
  name: text("name").primaryKey(),
  version: text("version").notNull(),
  title: text("title"),
  description: text("description").notNull(),
  server: text("server_json", { mode: "json" }).$type<unknown>().notNull(),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull(),
});
