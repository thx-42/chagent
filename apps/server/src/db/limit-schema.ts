import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { workspace } from "./schema.ts";

/** A workspace's resource limits (D-138); no row or null means no limit. */
export const workspaceLimit = sqliteTable("workspace_limit", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => workspace.id, { onDelete: "cascade" }),
  /** The memory its started projects and their browsers may reserve together. */
  memoryBytes: integer("memory_bytes"),
  /** The sum of the processor caps of its started projects. */
  cpus: integer("cpus"),
  /** The hours its provider machines may run in a calendar month (D-138). */
  vmHours: integer("vm_hours"),
});
