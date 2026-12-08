import type { AgentAppearance, AgentEdit } from "@chagent/shared";

/** How long an agent's lines stay marked in the editor. */
export const recentMs = 2 * 60 * 1000;

/** The last write of an agent in one file, and how many it made there. */
export type FileWrites = {
  path: string;
  startLine: number;
  endLine: number;
  at: string;
  count: number;
};

const newestFirst = (a: { at: string }, b: { at: string }) =>
  Date.parse(b.at) - Date.parse(a.at);

/** An agent's writes, one entry per file, the most recently written file first. */
export function writesByFile(
  edits: readonly AgentEdit[],
  agentMemberId: string,
): FileWrites[] {
  const files = new Map<string, FileWrites>();
  for (const edit of [...edits].sort(newestFirst)) {
    if (edit.agentMemberId !== agentMemberId) continue;
    const seen = files.get(edit.path);
    if (seen) seen.count += 1;
    else
      files.set(edit.path, {
        path: edit.path,
        startLine: edit.startLine,
        endLine: edit.endLine,
        at: edit.at,
        count: 1,
      });
  }
  return [...files.values()];
}

/** The writes in a file still recent at `now`, newest first. */
export function recentEdits(
  edits: readonly AgentEdit[],
  path: string,
  now: number,
): AgentEdit[] {
  return edits
    .filter(
      (edit) => edit.path === path && now - Date.parse(edit.at) < recentMs,
    )
    .sort(newestFirst);
}

/** The newest write in a file, whenever it was: a change on disk to read back. */
export function lastWriteAt(
  edits: readonly AgentEdit[],
  path: string,
): string | null {
  let last: string | null = null;
  for (const edit of edits) {
    if (edit.path !== path) continue;
    if (last === null || Date.parse(edit.at) > Date.parse(last)) last = edit.at;
  }
  return last;
}

/** Whether some agent wrote anywhere in the project lately. */
export function anyRecent(edits: readonly AgentEdit[], now: number): boolean {
  return edits.some((edit) => now - Date.parse(edit.at) < recentMs);
}

/** An agent's colour: its coat's hue, as on its profile banner; the accent otherwise. */
export function agentColor(appearance: AgentAppearance | undefined): string {
  return appearance === undefined
    ? "var(--accent)"
    : `hsl(${appearance.hue} 70% 60%)`;
}

/** A CSS class name for an agent's marks, safe whatever its id is made of. */
export function agentClass(agentMemberId: string): string {
  return `agent-edit-${agentMemberId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}
