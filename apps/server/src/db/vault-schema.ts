import {
  blob,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { workspace } from "./schema.ts";

/** Encrypted secrets (AES-256-GCM); everywhere else holds `{{vault:name}}`. */
export const vaultSecret = sqliteTable(
  "vault_secret",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    ciphertext: blob("ciphertext", { mode: "buffer" }).notNull(),
    iv: blob("iv", { mode: "buffer" }).notNull(),
    tag: blob("tag", { mode: "buffer" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("vault_secret_workspace_name_unique").on(t.workspaceId, t.name),
  ],
);

/**
 * A login a human keeps for the agents (D-096): its value sits in the vault
 * under `vault_name`; agents only see its name, what it is for and its sites.
 */
export const agentSecret = sqliteTable(
  "agent_secret",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** What agents write in `{{vault:name}}`. */
    name: text("name").notNull(),
    description: text("description").notNull(),
    sites: text("sites_json", { mode: "json" }).$type<string[]>().notNull(),
    vaultName: text("vault_name").notNull(),
    createdByMemberId: text("created_by_member_id").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("agent_secret_workspace_name_unique").on(t.workspaceId, t.name),
  ],
);
