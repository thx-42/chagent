import { sql } from "drizzle-orm";
import {
  check,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { agentGroup } from "./org-schema.ts";
import { project } from "./project-schema.ts";
// Only read inside references(): the cycle with schema.ts is harmless.
import { member, workspace } from "./schema.ts";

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
    /** A group whose chief answers by default; at most one of the two (D-168). */
    principalGroupId: text("principal_group_id").references(
      () => agentGroup.id,
      { onDelete: "set null" },
    ),
    dmMemberId: text("dm_member_id"),
    /** Only the members listed in `channel_member` are in it (D-061). */
    restricted: integer("restricted", { mode: "boolean" })
      .notNull()
      .default(false),
    categoryId: text("category_id").references(() => roomCategory.id, {
      onDelete: "set null",
    }),
    /** Order among the rooms of the same category. */
    position: integer("position").notNull().default(0),
    /**
     * Set on a project's conversation (D-141): a room kept out of the rooms
     * lists, one per project.
     */
    projectId: text("project_id").references(() => project.id, {
      onDelete: "cascade",
    }),
  },
  (t) => [
    check("channel_kind_valid", sql`${t.kind} IN ('room', 'dm')`),
    uniqueIndex("channel_project_unique").on(t.projectId),
  ],
);

/** Who is in a restricted room: humans and agents. */
export const channelMember = sqliteTable(
  "channel_member",
  {
    channelId: text("channel_id")
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.memberId] })],
);

/** A conversation a member silenced: no badge, no notification (D-130). */
export const channelMute = sqliteTable(
  "channel_mute",
  {
    channelId: text("channel_id")
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.memberId] })],
);
