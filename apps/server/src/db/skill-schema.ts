import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { member, workspace } from "./schema.ts";

const at = (name: string) => integer(name, { mode: "timestamp_ms" });

/** Every write of a skill, so its story can be read and undone. */
export const skillRevision = sqliteTable(
  "skill_revision",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    action: text("action", {
      enum: ["create", "update", "delete", "restore"],
    }).notNull(),
    /** Null once the member who wrote it is gone. */
    authorMemberId: text("author_member_id").references(() => member.id, {
      onDelete: "set null",
    }),
    description: text("description").notNull(),
    body: text("body").notNull(),
    createdAt: at("created_at").notNull(),
  },
  (t) => [
    check(
      "skill_revision_action_valid",
      sql`${t.action} IN ('create', 'update', 'delete', 'restore')`,
    ),
    index("skill_revision_workspace_name_index").on(
      t.workspaceId,
      t.name,
      t.createdAt,
    ),
  ],
);

/** One use of a skill by an agent, to show who relies on it. */
export const skillUse = sqliteTable(
  "skill_use",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    agentMemberId: text("agent_member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    threadId: text("thread_id"),
    usedAt: at("used_at").notNull(),
  },
  (t) => [index("skill_use_workspace_name_index").on(t.workspaceId, t.name)],
);
