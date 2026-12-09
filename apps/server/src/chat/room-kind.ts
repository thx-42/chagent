import { and, eq, isNull } from "drizzle-orm";
import { channel } from "../db/schema.ts";

/** A room of the sidebar: not a private conversation, not a project's (D-141). */
export function isRoom() {
  return and(eq(channel.kind, "room"), isNull(channel.projectId));
}
