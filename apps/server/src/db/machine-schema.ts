import type { MachineDescription, MachineUsage } from "@chagent/shared";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const date = (name: string) => integer(name, { mode: "timestamp_ms" });

/** A place where projects' environments run; "local" is this server. */
export const machine = sqliteTable("machine", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["local", "ssh"] }).notNull(),
  state: text("state", { enum: ["online", "offline"] }).notNull(),
  description: text("description", {
    mode: "json",
  }).$type<MachineDescription>(),
  usage: text("usage", { mode: "json" }).$type<MachineUsage>(),
  /** Kept for chagent itself, never given to a project (D-138). */
  reservedMemoryBytes: integer("reserved_memory_bytes")
    .notNull()
    .default(2_147_483_648),
  updatedAt: date("updated_at").notNull(),
  createdAt: date("created_at").notNull(),
});
