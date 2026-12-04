import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { workspace } from "./schema.ts";

/** A group of rooms in the sidebar, as Discord's categories. */
export const roomCategory = sqliteTable("room_category", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspace.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const channel = sqliteTable(
  "channel",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["room", "dm"] }).notNull(),
    name: text("name"),
    description: text("description").notNull().default(""),
    principalAgentMemberId: text("principal_agent_member_id"),
    dmMemberId: text("dm_member_id"),
    categoryId: text("category_id").references(() => roomCategory.id, {
      onDelete: "set null",
    }),
    /** Order among the rooms of the same category. */
    position: integer("position").notNull().default(0),
  },
  (t) => [check("channel_kind_valid", sql`${t.kind} IN ('room', 'dm')`)],
);
