import type { AgentEdit } from "@chagent/shared";

/** How many writes are kept per project: the IDE shows the latest. */
const kept = 50;

const linesOf = (text: string) => text.replace(/\n$/, "").split("\n");

/**
 * The lines of `after` that differ from `before`: what is left once the lines
 * both share at the start and at the end are set aside. A file written whole
 * (nothing known before) counts all its lines.
 */
export function changedLines(
  before: string | undefined,
  after: string,
): { startLine: number; endLine: number } {
  const next = linesOf(after);
  if (before === undefined) return { startLine: 1, endLine: next.length };
  const previous = linesOf(before);
  let head = 0;
  while (
    head < next.length &&
    head < previous.length &&
    next[head] === previous[head]
  ) {
    head += 1;
  }
  let tail = 0;
  while (
    tail < next.length - head &&
    tail < previous.length - head &&
    next[next.length - 1 - tail] === previous[previous.length - 1 - tail]
  ) {
    tail += 1;
  }
  const startLine = Math.min(head + 1, next.length);
  return { startLine, endLine: Math.max(startLine, next.length - tail) };
}

/** The agents' latest writes in each project, in memory (D-141). */
export function createAgentEdits() {
  const byProject = new Map<string, AgentEdit[]>();
  return {
    record(edit: Omit<AgentEdit, "at">, at = new Date()): void {
      const list = byProject.get(edit.projectId) ?? [];
      list.push({ ...edit, at: at.toISOString() });
      byProject.set(edit.projectId, list.slice(-kept));
    },
    /** The latest writes in the project, newest last. */
    recent: (projectId: string): AgentEdit[] => [
      ...(byProject.get(projectId) ?? []),
    ],
  };
}

export type AgentEdits = ReturnType<typeof createAgentEdits>;
