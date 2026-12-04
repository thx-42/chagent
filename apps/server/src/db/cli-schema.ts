import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { provider, thread } from "./schema.ts";

/** The session a subscription CLI keeps for one agent in one thread (D-037). */
export const cliSession = sqliteTable(
  "cli_session",
  {
    threadId: text("thread_id")
      .notNull()
      .references(() => thread.id, { onDelete: "cascade" }),
    agentMemberId: text("agent_member_id").notNull(),
    providerId: text("provider_id")
      .notNull()
      .references(() => provider.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull(),
    /** The tools the session was given: another set needs a new session. */
    toolsKey: text("tools_key").notNull(),
    /** The last thread message the session has seen. */
    seenMessageId: text("seen_message_id"),
  },
  (t) => [primaryKey({ columns: [t.threadId, t.agentMemberId] })],
);
