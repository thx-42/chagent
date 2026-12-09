import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema.ts";

/** The status a human picked; without a row, they are simply online. */
export const presenceChoice = sqliteTable("presence_choice", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  choice: text("choice", {
    enum: ["online", "idle", "dnd", "invisible"],
  }).notNull(),
});
