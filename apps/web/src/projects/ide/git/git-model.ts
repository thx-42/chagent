import {
  type GitBranches,
  type GitChange,
  type GitFileStatus,
  gitBranchNameSchema,
} from "@chagent/shared";

/** One line of the Git panel: a file on one side, index or working copy. */
export type GitEntry = {
  path: string;
  name: string;
  dir: string;
  letter: StatusLetter;
  staged: boolean;
};

export type StatusLetter = "M" | "A" | "D" | "R" | "C" | "U" | "?";

const letters: Partial<Record<GitChange, StatusLetter>> = {
  modified: "M",
  added: "A",
  deleted: "D",
  renamed: "R",
  copied: "C",
  conflicted: "U",
  untracked: "?",
};

/** The letter Git shows for a change; none for an unchanged or ignored side. */
export function statusLetter(change: GitChange): StatusLetter | null {
  return letters[change] ?? null;
}

/** A path cut into its file name and the folder it lives in ("" at the root). */
export function splitPath(path: string): { name: string; dir: string } {
  const cut = path.lastIndexOf("/");
  return cut < 0
    ? { name: path, dir: "" }
    : { name: path.slice(cut + 1), dir: path.slice(0, cut) };
}

function entry(
  file: GitFileStatus,
  letter: StatusLetter,
  staged: boolean,
): GitEntry {
  return { path: file.path, ...splitPath(file.path), letter, staged };
}

/**
 * The status split in two groups: what is staged, and what is not yet
 * (unstaged, untracked and conflicted files). A file changed on both sides is
 * in both groups.
 */
export function groupStatus(files: readonly GitFileStatus[]): {
  staged: GitEntry[];
  changes: GitEntry[];
} {
  const staged: GitEntry[] = [];
  const changes: GitEntry[] = [];
  for (const file of files) {
    if (file.index === "conflicted" || file.worktree === "conflicted") {
      changes.push(entry(file, "U", false));
      continue;
    }
    if (file.index === "untracked" || file.worktree === "untracked") {
      changes.push(entry(file, "?", false));
      continue;
    }
    const indexLetter = statusLetter(file.index);
    if (indexLetter !== null) staged.push(entry(file, indexLetter, true));
    const worktreeLetter = statusLetter(file.worktree);
    if (worktreeLetter !== null) {
      changes.push(entry(file, worktreeLetter, false));
    }
  }
  return { staged, changes };
}

/** What the branch menu lists for a search, and the branch it offers to create. */
export function filterBranches(
  branches: GitBranches["branches"],
  query: string,
): {
  local: GitBranches["branches"];
  remote: GitBranches["branches"];
  create: string | null;
} {
  const text = query.trim();
  const needle = text.toLowerCase();
  const shown = branches.filter((branch) =>
    branch.name.toLowerCase().includes(needle),
  );
  const exists = branches.some((branch) => branch.name === text);
  const valid = gitBranchNameSchema.safeParse(text).success;
  return {
    local: shown.filter((branch) => !branch.remote),
    remote: shown.filter((branch) => branch.remote),
    create: valid && !exists ? text : null,
  };
}

const diffPrefix = "/diff/";

/** An editor tab that shows a diff; project paths never start with "/", so keys cannot clash. */
export function diffTabKey(path: string, staged: boolean): string {
  return `${diffPrefix}${staged ? "staged" : "changes"}/${path}`;
}

/** The diff an editor tab shows, or null for a file tab. */
export function parseDiffTab(
  key: string,
): { path: string; staged: boolean } | null {
  if (!key.startsWith(diffPrefix)) return null;
  const rest = key.slice(diffPrefix.length);
  const cut = rest.indexOf("/");
  if (cut < 0) return null;
  return { path: rest.slice(cut + 1), staged: rest.slice(0, cut) === "staged" };
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** How long ago a date was, in the largest unit that fits (seconds count as 0 minutes). */
export function timeAgo(
  date: string,
  now: number,
): { value: number; unit: Intl.RelativeTimeFormatUnit } {
  const seconds = Math.max(0, (now - Date.parse(date)) / 1000);
  for (const [unit, size] of units) {
    if (seconds >= size) return { value: -Math.floor(seconds / size), unit };
  }
  return { value: 0, unit: "minute" };
}
