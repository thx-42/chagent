import type {
  Project,
  ProjectSession,
  SessionCheckpoint,
} from "@chagent/shared";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { shellQuote } from "./project-clone.ts";
import {
  GIT,
  gitFailed,
  type Link,
  runGit,
  runGitOrFail,
} from "./project-git-exec.ts";
import { sessionOfThread } from "./project-sessions.ts";
import { projectOf } from "./project-store.ts";
import { sessionLink } from "./session-link.ts";

/** Exit code of the restore script when the checkpoint does not exist. */
const UNKNOWN = 3;

const refDir = (sessionId: string) => `refs/chagent/turns/${sessionId}`;

/**
 * Keeps the session's files as they are: a commit of the whole working tree
 * (new files included, ignored ones not) hung under a ref of ours, built in a
 * temporary index so the person's staging and branch stay untouched.
 */
export function snapshotScript(sessionId: string, runId: string): string {
  const dir = shellQuote(refDir(sessionId));
  return [
    "set -e",
    `n=$(( $(${GIT} for-each-ref ${dir} --format=x | wc -l) + 1 ))`,
    "index=$(mktemp)",
    "trap 'rm -f \"$index\"' EXIT",
    'export GIT_INDEX_FILE="$index"',
    `${GIT} read-tree HEAD`,
    `${GIT} add -A`,
    `tree=$(${GIT} write-tree)`,
    `commit=$(${GIT} -c user.name=chagent -c user.email=chagent@localhost commit-tree "$tree" -p HEAD -m "turn $n ${runId}")`,
    `${GIT} update-ref ${shellQuote(`${refDir(sessionId)}/`)}"$n" "$commit"`,
    'echo "$n"',
  ].join("\n");
}

/** Puts the working tree back as the checkpoint kept it; commits are not undone. */
export function restoreScript(sessionId: string, n: number): string {
  const ref = shellQuote(`${refDir(sessionId)}/${n}`);
  return [
    "set -e",
    `${GIT} rev-parse --verify --quiet ${ref}'^{commit}' >/dev/null || exit ${UNKNOWN}`,
    `${GIT} read-tree -u --reset ${ref}`,
    `${GIT} clean -fdq`,
    // The index goes back to HEAD: what differs shows as the person's changes.
    `${GIT} reset -q`,
  ].join("\n");
}

/** Takes the checkpoint after a turn of a session; `link` works from its folder. */
export async function takeCheckpoint(
  link: Link,
  session: ProjectSession,
  runId: string,
): Promise<number> {
  const done = await runGitOrFail(
    link,
    session.projectId,
    snapshotScript(session.id, runId),
    60_000,
  );
  return Number(done.stdout.trim());
}

/** A session's checkpoints, the first turn first. */
export async function listCheckpoints(
  link: Link,
  session: ProjectSession,
): Promise<SessionCheckpoint[]> {
  const format = "%(refname:lstrip=4)%09%(creatordate:unix)%09%(subject)";
  const done = await runGitOrFail(
    link,
    session.projectId,
    `${GIT} for-each-ref ${shellQuote(refDir(session.id))} --format=${shellQuote(format)}`,
  );
  const found: SessionCheckpoint[] = [];
  for (const row of done.stdout.split("\n")) {
    const [n, seconds, subject] = row.split("\t");
    const runId = subject?.split(" ")[2];
    if (!n || !seconds || !runId) continue;
    found.push({
      n: Number(n),
      runId,
      createdAt: new Date(Number(seconds) * 1000).toISOString(),
    });
  }
  return found.sort((a, b) => a.n - b.n);
}

/** Goes back to a checkpoint's files; an unknown one says so. */
export async function restoreCheckpoint(
  link: Link,
  session: ProjectSession,
  n: number,
): Promise<void> {
  const done = await runGit(
    link,
    session.projectId,
    restoreScript(session.id, n),
    60_000,
  );
  if (done.exitCode === UNKNOWN) {
    throw new AppError(
      "CHECKPOINT_UNKNOWN",
      "projects:errors.checkpointUnknown",
      { params: { n } },
    );
  }
  if (done.exitCode !== 0) throw gitFailed(done);
}

/**
 * After a turn in a running project's session: the checkpoint of its files.
 * Anything else (no session, an ended one, a stopped project) keeps nothing.
 */
export async function keepSessionTurn(
  deps: {
    db: Database;
    linkOf(target: Project): Parameters<typeof sessionLink>[0];
  },
  job: { threadId: string; runId: string; workspaceId: string },
): Promise<void> {
  const session = sessionOfThread(deps.db, job.threadId);
  if (session?.state !== "active") return;
  const target = projectOf(deps.db, job.workspaceId, session.projectId);
  if (target.state !== "running") return;
  const link = sessionLink(deps.linkOf(target), session.path);
  await takeCheckpoint(link, session, job.runId);
}
