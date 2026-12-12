import type { Locale } from "@felis/shared";
import { actsForOwner, requesterOf } from "../agents/personal-guard.ts";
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
    /** The run: its requester's own file is added, a stranger sees no private memory (D-226). */
    runId?: string;
    threadId?: string;
  },
  locale: Locale,
  now = new Date(),
): string {
  const { workspaceId, agentMemberId, outside = false } = input;
  const about = input.runId ? requesterOf(db, input.runId) : null;
  const stranger =
    input.runId !== undefined &&
    input.threadId !== undefined &&
    !actsForOwner(db, {
      runId: input.runId,
      threadId: input.threadId,
      agentMemberId,
    });
  const scopes = [
    [null, "runs:memory.shared", budgets.shared, null],
    [agentMemberId, "runs:memory.own", budgets.own, null],
    ...(about === null
      ? []
      : [
          [agentMemberId, "runs:memory.person", budgets.person, about] as const,
        ]),
  ] as const;
  const parts = scopes
    .filter(([owner]) => !(outside && owner === null))
    .map(([ownerMemberId, title, budget, aboutUserId]) => {
      const rows = [
        ...listMemories(db, { workspaceId, ownerMemberId }),
        ...(ownerMemberId && aboutUserId === null
          ? broughtMemories(db, ownerMemberId)
          : []),
      ].filter(
        (row) => row.aboutUserId === aboutUserId && !(stranger && row.travels),
      );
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
