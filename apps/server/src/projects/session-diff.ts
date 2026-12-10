import type {
  GitDiffLines,
  ProjectSession,
  SessionDiffScope,
} from "@felis/shared";
import { shellQuote } from "./project-clone.ts";
import { gitDiffWindow } from "./project-git-diff.ts";
import { GIT, GIT_PATHS, type Link, runGitOrFail } from "./project-git-exec.ts";

export type DiffTarget = { scope: SessionDiffScope; n?: number | undefined };

/** Builds the tree of the working tree, new files included, in a temporary index. */
const snapshotFunction = [
  "snap() {",
  "  index=$(mktemp)",
  `  GIT_INDEX_FILE="$index" ${GIT} read-tree HEAD`,
  `  GIT_INDEX_FILE="$index" ${GIT} add -A`,
  `  GIT_INDEX_FILE="$index" ${GIT} write-tree`,
  '  rm -f "$index"',
  "}",
].join("\n");

/**
 * Shell lines that set `from` and `to`, the two trees a scope compares: the
 * last turn is one checkpoint against the one before (or the branch's start),
 * the rest are the work tree or HEAD against HEAD or the branch's start.
 */
export function rangeScript(
  session: ProjectSession,
  target: DiffTarget,
): string {
  const start = `$(${GIT} merge-base ${shellQuote(session.baseBranch)} HEAD)`;
  const turn = (n: number) => shellQuote(`refs/felis/turns/${session.id}/${n}`);
  const pairs: Record<SessionDiffScope, [string, string]> = {
    uncommitted: ["HEAD", "$(snap)"],
    commits: [start, "HEAD"],
    branch: [start, "$(snap)"],
    turn: [
      target.n !== undefined && target.n > 1 ? turn(target.n - 1) : start,
      turn(target.n ?? 1),
    ],
  };
  const [from, to] = pairs[target.scope];
  return `set -e\n${snapshotFunction}\nfrom=${from}\nto=${to}`;
}

// A rename stays a deletion and an addition: the window then has lines to show.
const DIFF = `${GIT} diff --no-color --no-ext-diff --no-renames`;
// The same, for one file: `app/[id]/page.tsx` is a path, not a pattern.
const FILE_DIFF = `${GIT_PATHS} diff --no-color --no-ext-diff --no-renames`;

/** The files a scope changed, with their lines added and removed. */
export async function sessionDiffFiles(
  link: Link,
  session: ProjectSession,
  target: DiffTarget,
): Promise<{ path: string; added: number; removed: number }[]> {
  const done = await runGitOrFail(
    link,
    session.projectId,
    `${rangeScript(session, target)}\n${DIFF} --numstat "$from" "$to"`,
    60_000,
  );
  return done.stdout
    .split("\n")
    .filter((row) => row !== "")
    .map((row) => {
      const [added, removed, ...path] = row.split("\t");
      // A binary file prints "-": it has no lines to count.
      return {
        path: path.join("\t"),
        added: Number(added) || 0,
        removed: Number(removed) || 0,
      };
    });
}

/** A window of one file's diff in a scope. */
export function sessionDiffLines(
  link: Link,
  session: ProjectSession,
  input: DiffTarget & { path: string; start: number },
): Promise<GitDiffLines> {
  return gitDiffWindow(link, session.projectId, {
    command: `${rangeScript(session, input)}\n${FILE_DIFF} -U3 "$from" "$to" -- ${shellQuote(input.path)}`,
    path: input.path,
    start: input.start,
  });
}

/** A GitHub remote, https or ssh, as the page that opens a pull request for a branch. */
export function compareUrl(
  remote: string,
  base: string,
  branch: string,
): string | null {
  const found =
    /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(
      remote.trim(),
    );
  if (!found) return null;
  const path = (name: string) =>
    name.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/${found[1]}/${found[2]}/compare/${path(base)}...${path(branch)}?expand=1`;
}

/** Where to open the session's pull request, or null without a GitHub origin. */
export async function sessionPullRequestUrl(
  link: Link,
  session: ProjectSession,
): Promise<string | null> {
  if (session.branch === null) return null;
  const done = await runGitOrFail(
    link,
    session.projectId,
    `${GIT} remote get-url origin 2>/dev/null || true`,
  );
  return compareUrl(done.stdout, session.baseBranch, session.branch);
}
