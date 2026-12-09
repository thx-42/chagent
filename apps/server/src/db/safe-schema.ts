import {
  blob,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema.ts";
// Only read inside references(): the cycle with schema.ts is harmless.
import { member, workspace } from "./schema.ts";

const at = (name: string) => integer(name, { mode: "timestamp_ms" });

/**
 * A vault of the vault space (D-097): a human's personal one, or one shared
 * within the workspace. The workspace's own shared vault has no name.
 */
export const safe = sqliteTable(
  "safe",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["personal", "shared"] }).notNull(),
    ownerUserId: text("owner_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    name: text("name"),
    createdAt: at("created_at").notNull(),
  },
  (t) => [index("safe_workspace_idx").on(t.workspaceId)],
);

/** Who sees a shared vault beside the workspace's owners. */
export const safeMember = sqliteTable(
  "safe_member",
  {
    safeId: text("safe_id")
      .notNull()
      .references(() => safe.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["edit", "read"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.safeId, t.memberId] })],
);

/** An item: its secret fields are encrypted together (AES-256-GCM). */
export const safeItem = sqliteTable(
  "safe_item",
  {
    id: text("id").primaryKey(),
    safeId: text("safe_id")
      .notNull()
      .references(() => safe.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: ["login", "passkey", "secret", "card"],
    }).notNull(),
    /** What agents write in `{{vault:name}}`, unique in the workspace. */
    name: text("name").notNull(),
    description: text("description").notNull(),
    subtitle: text("subtitle").notNull(),
    sites: text("sites_json", { mode: "json" }).$type<string[]>().notNull(),
    allAgents: integer("all_agents", { mode: "boolean" }).notNull(),
    agentIds: text("agent_ids_json", { mode: "json" })
      .$type<string[]>()
      .notNull(),
    createdByAgentId: text("created_by_agent_id"),
    ciphertext: blob("ciphertext", { mode: "buffer" }).notNull(),
    iv: blob("iv", { mode: "buffer" }).notNull(),
    tag: blob("tag", { mode: "buffer" }).notNull(),
    createdAt: at("created_at").notNull(),
    updatedAt: at("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("safe_item_workspace_name_unique").on(t.workspaceId, t.name),
    index("safe_item_safe_idx").on(t.safeId),
  ],
);

/** Each use of an item by an agent, allowed or blocked by the guard. */
export const safeUse = sqliteTable(
  "safe_use",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => safeItem.id, { onDelete: "cascade" }),
    agentMemberId: text("agent_member_id").notNull(),
    runId: text("run_id").notNull(),
    threadId: text("thread_id").notNull(),
    verdict: text("verdict", { enum: ["allow", "block"] }).notNull(),
    reason: text("reason").notNull(),
    createdAt: at("created_at").notNull(),
  },
  (t) => [index("safe_use_item_idx").on(t.itemId, t.createdAt)],
);
