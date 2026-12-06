import { groupColors } from "@chagent/shared";
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { member, workspace } from "./schema.ts";

/** A group of agents in one workspace, as Discord's roles (D-129). */
export const agentGroup = sqliteTable(
  "agent_group",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color", { enum: groupColors }).notNull(),
    chiefMemberId: text("chief_member_id").references(() => member.id, {
      onDelete: "set null",
    }),
    position: integer("position").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("agent_group_workspace_name").on(t.workspaceId, t.name)],
);

/**
 * Where an agent's seat stands in its workspace's org chart: a seat, not the
 * agent's file, so a visiting personal agent has a place too (D-129).
 */
export const orgPlace = sqliteTable("org_place", {
  memberId: text("member_id")
    .primaryKey()
    .references(() => member.id, { onDelete: "cascade" }),
  reportsToMemberId: text("reports_to_member_id").references(() => member.id, {
    onDelete: "set null",
  }),
  groupId: text("group_id").references(() => agentGroup.id, {
    onDelete: "set null",
  }),
});
