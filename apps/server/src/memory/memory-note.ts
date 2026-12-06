import type { Locale } from "@chagent/shared";
import type { Database } from "../db/database.ts";
import { translate } from "../i18n/i18n.ts";
import { budgets, injected, line } from "./memory-block.ts";
import { broughtMemories, listMemories } from "./memory-store.ts";

/** The memory block of one agent's prompt: the shared memory, then its own. */
export function memoryBlock(
  db: Database,
  input: {
    workspaceId: string;
    agentMemberId: string;
    /** A personal agent in private: no workspace knowledge there. */
    outside?: boolean;
  },
  locale: Locale,
  now = new Date(),
): string {
  const { workspaceId, agentMemberId, outside = false } = input;
  const scopes = [
    [null, "runs:memory.shared", budgets.shared],
    [agentMemberId, "runs:memory.own", budgets.own],
  ] as const;
  const parts = scopes
    .filter(([owner]) => !(outside && owner === null))
    .map(([ownerMemberId, title, budget]) => {
      const rows = [
        ...listMemories(db, { workspaceId, ownerMemberId }),
        ...(ownerMemberId ? broughtMemories(db, ownerMemberId) : []),
      ];
      const { kept } = injected(rows, budget, now);
      const left = rows.length - kept.length;
      return [
        translate(locale, title),
        ...(kept.length > 0
          ? kept.map((row) => line(row, locale))
          : [translate(locale, "runs:memory.empty")]),
        ...(left > 0
          ? [translate(locale, "runs:memory.more", { count: left })]
          : []),
      ].join("\n");
    });
  parts.unshift(
    translate(locale, outside ? "runs:memory.private" : "runs:memory.scope"),
  );
  return [translate(locale, "runs:memory.guide"), ...parts].join("\n");
}
