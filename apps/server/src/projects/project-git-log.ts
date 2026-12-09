import {
  type GitBranches,
  type GitCommit,
  type GitLog,
  gitBranchesSchema,
  gitCommitSchema,
} from "@chagent/shared";
import { GIT, gitFailed, type Link, runGit } from "./project-git-exec.ts";

const DEFAULT_LOG_LIMIT = 200;
const MAX_LOG_LIMIT = 500;
const FIELD = "\x1f";
const LOG_FORMAT = ["%H", "%P", "%an", "%ae", "%aI", "%s", "%D"].join("%x1f");

/** `%D` reads `HEAD -> main, origin/main, tag: v1`: each name stands alone. */
function refsOf(decoration: string): string[] {
  return decoration
    .split(", ")
    .flatMap((ref) => ref.split(" -> "))
    .filter((ref) => ref !== "");
}

function commitOf(record: string): GitCommit | undefined {
  const [hash, parents, author, email, date, subject, refs] = record
    .replace(/^\n/, "")
    .split(FIELD);
  const parsed = gitCommitSchema.safeParse({
    hash,
    parents: parents ? parents.split(" ") : [],
    author,
    email,
    date,
    subject,
    refs: refsOf(refs ?? ""),
  });
  return parsed.success ? parsed.data : undefined;
}

/** The history of every branch, in topological order, for the graph. */
export async function gitLog(
  link: Link,
  projectId: string,
  limit = DEFAULT_LOG_LIMIT,
): Promise<GitLog> {
  const count = Math.min(Math.max(Math.trunc(limit), 1), MAX_LOG_LIMIT);
  const result = await runGit(
    link,
    projectId,
    `${GIT} log --all --topo-order -z -n ${count + 1} --format=${LOG_FORMAT}`,
  );
  if (result.exitCode !== 0) {
    // A repository without any commit has no history yet.
    if (/does not have any commits/.test(result.stderr)) {
      return { commits: [], truncated: false };
    }
    throw gitFailed(result);
  }
  const records = result.stdout.split("\0").filter((record) => record !== "");
  if (result.truncated) records.pop();
  const commits = records
    .map(commitOf)
    .filter((commit) => commit !== undefined);
  return {
    commits: commits.slice(0, count),
    truncated: result.truncated || commits.length > count,
  };
}

const BRANCH_FORMAT = [
  "%(refname)",
  "%(upstream:short)",
  "%(committerdate:iso-strict)",
  "%(HEAD)",
].join("%1f");

/** Local branches, then remote ones, without the remotes' `HEAD` pointers. */
export async function gitBranches(
  link: Link,
  projectId: string,
): Promise<GitBranches> {
  const result = await runGit(
    link,
    projectId,
    `${GIT} for-each-ref --format='${BRANCH_FORMAT}' refs/heads refs/remotes`,
  );
  if (result.exitCode !== 0) throw gitFailed(result);
  const branches: GitBranches = { current: null, branches: [] };
  for (const line of result.stdout.split("\n")) {
    const [ref = "", upstream = "", date = "", head] = line.split(FIELD);
    const remote = ref.startsWith("refs/remotes/");
    if (!remote && !ref.startsWith("refs/heads/")) continue;
    if (remote && ref.endsWith("/HEAD")) continue;
    const name = ref.replace(/^refs\/(heads|remotes)\//, "");
    if (head === "*") branches.current = name;
    branches.branches.push({
      name,
      remote,
      upstream: upstream === "" ? null : upstream,
      lastCommitDate: date,
    });
  }
  return gitBranchesSchema.parse(branches);
}
