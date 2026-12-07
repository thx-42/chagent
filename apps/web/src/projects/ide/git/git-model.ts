import {
  type GitBranches,
  type GitChange,
  type GitFileStatus,
  gitBranchNameSchema,
} from "@chagent/shared";

/**
 * One line of the Git panel: a changed file, checked when all its changes are
 * staged, "mixed" when it has both staged and unstaged changes.
 */
export type GitEntry = {
  path: string;
  name: string;
  dir: string;
  letter: StatusLetter;
  checked: boolean | "mixed";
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

function entry(file: GitFileStatus): GitEntry {
  const place = { path: file.path, ...splitPath(file.path) };
  if (file.index === "conflicted" || file.worktree === "conflicted") {
    return { ...place, letter: "U", checked: false };
  }
  if (file.index === "untracked" || file.worktree === "untracked") {
    return { ...place, letter: "?", checked: false };
  }
  const index = statusLetter(file.index);
  const worktree = statusLetter(file.worktree);
  const checked =
    worktree === null ? true : index === null ? false : ("mixed" as const);
  return { ...place, letter: worktree ?? index ?? "M", checked };
}

/** Every changed file once, in the status' order; ignored files are left out. */
export function changeList(files: readonly GitFileStatus[]): GitEntry[] {
  return files
    .filter((file) => file.index !== "ignored" && file.worktree !== "ignored")
    .map(entry);
}

/** The files a commit would take: those with something staged. */
export function stagedCount(entries: readonly GitEntry[]): number {
  return entries.filter((entry) => entry.checked !== false).length;
}

/** The "all" box: checked when every file is fully staged, mixed when some are. */
export function allChecked(entries: readonly GitEntry[]): boolean | "mixed" {
  if (entries.length > 0 && entries.every((e) => e.checked === true)) {
    return true;
  }
  return entries.some((e) => e.checked !== false) ? "mixed" : false;
}

/**
 * The side a diff tab shows: the working copy against the index while the
 * file has unstaged changes, the index against HEAD once all is staged.
 */
export function diffStaged(entry: GitEntry | undefined): boolean {
  return entry?.checked === true;
}

/** The file `step` places away from `path` in the list, or null past an end. */
export function neighbour(
  entries: readonly GitEntry[],
  path: string,
  step: 1 | -1,
): string | null {
  const at = entries.findIndex((entry) => entry.path === path);
  if (at < 0) return null;
  return entries[at + step]?.path ?? null;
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
export function diffTabKey(path: string): string {
  return `${diffPrefix}${path}`;
}

/** The file whose diff an editor tab shows, or null for a file tab. */
export function parseDiffTab(key: string): string | null {
  return key.startsWith(diffPrefix) ? key.slice(diffPrefix.length) : null;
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
