import type { Locale } from "@chagent/shared";
import type { Database } from "../db/database.ts";
import { translate } from "../i18n/i18n.ts";
import { budgets, injected, line } from "./memory-block.ts";
import { listMemories } from "./memory-store.ts";

/** The memory block of one agent's prompt: the shared memory, then its own. */
export function memoryBlock(
  db: Database,
  input: { workspaceId: string; agentMemberId: string },
  locale: Locale,
  now = new Date(),
): string {
  const parts = (
    [
      [null, "runs:memory.shared", budgets.shared],
      [input.agentMemberId, "runs:memory.own", budgets.own],
    ] as const
  ).map(([ownerMemberId, title, budget]) => {
    const rows = listMemories(db, {
      workspaceId: input.workspaceId,
      ownerMemberId,
    });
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
  return [translate(locale, "runs:memory.guide"), ...parts].join("\n");
}
