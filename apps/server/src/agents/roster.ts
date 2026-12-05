import type { Locale } from "@chagent/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { agent, member } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import { readAgentFile } from "./agent-store.ts";

/**
 * The workspace's agents as one agent should know them: who they are, what
 * they do, whom they answer to, and its own place among them (D-082).
 */
export async function rosterNote(
  db: Database,
  input: { workspaceId: string; agentMemberId: string },
  locale: Locale,
): Promise<string> {
  const rows = db
    .select({ id: member.id, filePath: agent.filePath })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(
      and(eq(member.workspaceId, input.workspaceId), isNull(agent.retiredAt)),
    )
    .all();
  const files = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      ...(await readAgentFile(row.filePath)),
    })),
  );
  const self = files.find((file) => file.id === input.agentMemberId)?.header;
  const others = files.filter((file) => file.id !== input.agentMemberId);
  const lines = others.map(({ header }) =>
    translate(locale, "runs:prompt.roster.agent", {
      handle: header.handle,
      name: header.name,
      description: header.description || "—",
      boss: header.reportsTo
        ? translate(locale, "runs:prompt.roster.reportsTo", {
            handle: header.reportsTo,
          })
        : "",
    }),
  );
  const place = [
    self?.reportsTo &&
      translate(locale, "runs:prompt.roster.yourBoss", {
        handle: self.reportsTo,
      }),
    self?.directLine &&
      translate(locale, "runs:prompt.roster.directLine", {
        handle: self.directLine,
      }),
  ].filter(Boolean);
  if (lines.length === 0 && place.length === 0) return "";
  return [
    ...(lines.length > 0
      ? [translate(locale, "runs:prompt.roster.intro"), ...lines]
      : []),
    ...place,
  ].join("\n");
}
