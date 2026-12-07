import {
  type GitChange,
  type GitDiff,
  type GitFileStatus,
  type GitStatus,
  gitFileStatusSchema,
  projectPathSchema,
} from "@chagent/shared";
import { AppError } from "../errors.ts";
import { shellQuote } from "./project-clone.ts";
import { GIT, type Link, runGitOrFail } from "./project-git-exec.ts";

const MAX_DIFF_CHARS = 1_000_000;

const changeByLetter: Record<string, GitChange> = {
  ".": "unmodified",
  M: "modified",
  T: "modified",
  A: "added",
  D: "deleted",
  R: "renamed",
  C: "copied",
  U: "conflicted",
};

function changeOf(letter: string | undefined): GitChange {
  return changeByLetter[letter ?? "."] ?? "modified";
}

/** The rest of a record after `count` space-separated fields: the path, spaces included. */
function after(record: string, count: number): string {
  let index = 0;
  for (let field = 0; field < count; field += 1) {
    index = record.indexOf(" ", index) + 1;
    if (index === 0) return "";
  }
  return record.slice(index);
}

/** One `--porcelain=v2` entry; `next` gives the NUL-separated origin of a rename. */
function entryOf(
  record: string,
  next: () => string | undefined,
): GitFileStatus | undefined {
  const kind = record[0];
  const xy = record.slice(2, 4);
  let entry: unknown;
  if (kind === "1") {
    entry = {
      path: after(record, 8),
      index: changeOf(xy[0]),
      worktree: changeOf(xy[1]),
    };
  } else if (kind === "2") {
    entry = {
      path: after(record, 9),
      origPath: next(),
      index: changeOf(xy[0]),
      worktree: changeOf(xy[1]),
    };
  } else if (kind === "u") {
    entry = {
      path: after(record, 10),
      index: "conflicted",
      worktree: "conflicted",
    };
  } else if (kind === "?" || kind === "!") {
    const change = kind === "?" ? "untracked" : "ignored";
    entry = { path: record.slice(2), index: change, worktree: change };
  } else {
    return undefined;
  }
  const parsed = gitFileStatusSchema.safeParse(entry);
  return parsed.success ? parsed.data : undefined;
}

function applyHeader(status: GitStatus, record: string): void {
  const [, key, ...rest] = record.split(" ");
  const value = rest.join(" ");
  if (key === "branch.head") {
    status.branch = value === "(detached)" ? null : value;
  } else if (key === "branch.upstream") {
    status.upstream = value;
  } else if (key === "branch.ab") {
    const match = /^\+(\d+) -(\d+)$/.exec(value);
    status.ahead = Number(match?.[1] ?? 0);
    status.behind = Number(match?.[2] ?? 0);
  }
}

/** The branch and every changed file, read from `git status --porcelain=v2 -z`. */
export async function gitStatus(
  link: Link,
  projectId: string,
): Promise<GitStatus> {
  const result = await runGitOrFail(
    link,
    projectId,
    `${GIT} status --porcelain=v2 --branch -z --untracked-files=all`,
  );
  const records = result.stdout.split("\0");
  // Output past the limit may cut the last record in two.
  if (result.truncated) records.pop();
  const status: GitStatus = {
    branch: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    files: [],
  };
  let at = 0;
  const next = () => records[at++];
  while (at < records.length) {
    const record = next() ?? "";
    if (record.startsWith("# ")) applyHeader(status, record);
    else {
      const entry = entryOf(record, next);
      if (entry) status.files.push(entry);
    }
  }
  return status;
}

/** A command printing one side of a diff: nothing if the file is absent there. */
function sideCommand(source: string): string {
  return `${GIT} rev-parse --git-dir >/dev/null && (${source} 2>/dev/null | head -c ${MAX_DIFF_CHARS + 1})`;
}

async function sideOf(
  link: Link,
  projectId: string,
  source: string,
): Promise<{ text: string; truncated: boolean }> {
  const result = await runGitOrFail(link, projectId, sideCommand(source));
  const truncated = result.truncated || result.stdout.length > MAX_DIFF_CHARS;
  return { text: result.stdout.slice(0, MAX_DIFF_CHARS), truncated };
}

/** Both whole versions of a file: HEAD and index when staged, index and working copy otherwise. */
export async function gitDiff(
  link: Link,
  projectId: string,
  path: string,
  staged: boolean,
): Promise<GitDiff> {
  if (!projectPathSchema.safeParse(path).success) {
    throw new AppError("INVALID_REQUEST", "projects:errors.invalidPath");
  }
  const quoted = shellQuote(path);
  const inIndex = `${GIT} show ${shellQuote(`:${path}`)}`;
  const [original, modified] = await Promise.all([
    sideOf(
      link,
      projectId,
      staged ? `${GIT} show ${shellQuote(`HEAD:${path}`)}` : inIndex,
    ),
    sideOf(link, projectId, staged ? inIndex : `cat -- ${quoted}`),
  ]);
  return {
    path,
    original: original.text,
    modified: modified.text,
    truncated: original.truncated || modified.truncated,
  };
}
