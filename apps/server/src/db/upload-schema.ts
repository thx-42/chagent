import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { thread, workspace } from "./schema.ts";

/** A file sent in a conversation; its bytes live in data/workspaces/<ws>/files. */
export const upload = sqliteTable(
  "upload",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    threadId: text("thread_id").references(() => thread.id, {
      onDelete: "set null",
    }),
    memberId: text("member_id").notNull(),
    name: text("name").notNull(),
    mediaType: text("media_type").notNull(),
    size: integer("size").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("upload_workspace_index").on(t.workspaceId, t.createdAt)],
);
