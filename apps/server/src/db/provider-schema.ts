import { sqliteTable, text } from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { workspace } from "./schema.ts";

export const provider = sqliteTable("provider", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspace.id, { onDelete: "cascade" }),
  preset: text("preset").notNull(),
  name: text("name").notNull(),
  baseUrl: text("base_url").notNull(),
  // Null for a ChatGPT subscription, whose login lives in its own folder (D-041).
  apiKeyRef: text("api_key_ref"),
});
