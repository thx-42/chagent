import {
  GIT_DIFF_PAGE_LINES,
  type GitDiffLine,
  type GitDiffLines,
} from "@chagent/shared";

/** The most diff lines held at once: three pages. */
export const DIFF_KEEP_LINES = 3 * GIT_DIFF_PAGE_LINES;

/** The lines of a diff held in memory: `lines` start at line `start` of `total`. */
export type DiffWindow = {
  start: number;
  lines: GitDiffLine[];
  total: number;
};

type Page = Pick<GitDiffLines, "start" | "lines" | "total">;

export function windowOf(page: Page): DiffWindow {
  return { start: page.start, lines: page.lines, total: page.total };
}

/** Where the window ends: the start of the next page. */
export function windowEnd(window: DiffWindow): number {
  return window.start + window.lines.length;
}

export function hasMoreAfter(window: DiffWindow): boolean {
  return windowEnd(window) < window.total;
}

export function hasMoreBefore(window: DiffWindow): boolean {
  return window.start > 0;
}

/** Where the page before the window starts. */
export function previousStart(
  window: DiffWindow,
  pageLines = GIT_DIFF_PAGE_LINES,
): number {
  return Math.max(0, window.start - pageLines);
}

/** Adds a page at the end; past `keep` lines, the oldest leave from the start. */
export function appendPage(
  window: DiffWindow,
  page: Page,
  keep = DIFF_KEEP_LINES,
): DiffWindow {
  const lines = [...window.lines, ...page.lines];
  const drop = Math.max(0, lines.length - keep);
  return {
    start: window.start + drop,
    lines: lines.slice(drop),
    total: page.total,
  };
}

/**
 * Adds a page before the window, keeping only the lines the window lacks;
 * past `keep` lines, the last ones leave from the end.
 */
export function prependPage(
  window: DiffWindow,
  page: Page,
  keep = DIFF_KEEP_LINES,
): DiffWindow {
  const missing = page.lines.slice(0, window.start - page.start);
  return {
    start: page.start,
    lines: [...missing, ...window.lines].slice(0, keep),
    total: page.total,
  };
}

/**
 * Reads from `from` up to `to`: a page may stop early on long lines, so the
 * pages are joined until the range is whole (or the diff ends).
 */
export async function readRange(
  read: (start: number) => Promise<Page>,
  from: number,
  to: number,
): Promise<Page> {
  let range = await read(from);
  while (range.start + range.lines.length < Math.min(to, range.total)) {
    const next = await read(range.start + range.lines.length);
    if (next.lines.length === 0) break;
    range = {
      ...next,
      start: range.start,
      lines: [...range.lines, ...next.lines],
    };
  }
  return range;
}

/** One row of the side-by-side view; `at` is the index of its first line. */
export type DiffRow =
  | { kind: "hunk"; at: number; text: string }
  | {
      kind: "pair";
      at: number;
      left: GitDiffLine | null;
      right: GitDiffLine | null;
    };

/** The run of lines of `kind` from `index`. */
function runOf(lines: GitDiffLine[], index: number, kind: "add" | "del") {
  let end = index;
  while (lines[end]?.kind === kind) end += 1;
  return lines.slice(index, end);
}

/** Removals face the additions that follow them, line by line. */
function pairRows(dels: GitDiffLine[], adds: GitDiffLine[], at: number) {
  const rows: DiffRow[] = [];
  for (let i = 0; i < Math.max(dels.length, adds.length); i += 1) {
    const left = dels[i] ?? null;
    const right = adds[i] ?? null;
    rows.push({
      kind: "pair",
      at: at + (left ? i : dels.length + i),
      left,
      right,
    });
  }
  return rows;
}

/** The unified lines laid out side by side: before on the left, after on the right. */
export function sideBySideRows(lines: GitDiffLine[]): DiffRow[] {
  const rows: DiffRow[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined) break;
    if (line.kind === "hunk") {
      rows.push({ kind: "hunk", at: index, text: line.text });
      index += 1;
    } else if (line.kind === "context") {
      rows.push({ kind: "pair", at: index, left: line, right: line });
      index += 1;
    } else {
      const dels = runOf(lines, index, "del");
      const adds = runOf(lines, index + dels.length, "add");
      rows.push(...pairRows(dels, adds, index));
      index += dels.length + adds.length;
    }
  }
  return rows;
}
