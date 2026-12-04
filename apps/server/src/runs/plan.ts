import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { member, message } from "../db/schema.ts";

/** A human message asking for a plan before any action (D-050). */
export function isPlanRequest(bodyMd: string): boolean {
  return /^\/plan(\s|$)/.test(bodyMd.trimStart());
}

/** What the agent reads under a `/plan` message, whatever its engine. */
export const planNote =
  "(Mode plan : l’humain veut ton plan avant que tu agisses. Tu peux lire, mais tes actions qui changent quelque chose sont refusées. Présente ton plan en étapes numérotées, puis demande-lui avec `ask_choices` : « Lancer le plan » ou « Le modifier ».)";

/** The thread is in plan mode while its last human message is a `/plan`. */
export function planning(db: Database, threadId: string): boolean {
  const last = db
    .select({ bodyMd: message.bodyMd })
    .from(message)
    .innerJoin(member, eq(member.id, message.authorMemberId))
    .where(and(eq(message.threadId, threadId), isNotNull(member.userId)))
    .orderBy(desc(message.id))
    .get();
  return last !== undefined && isPlanRequest(last.bodyMd);
}
