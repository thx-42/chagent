import { AppError } from "../errors.ts";
import { GIT, type Link, runGitOrFail } from "./project-git-exec.ts";

/** The network can be slow; the credential may wait for a click (D-154). */
const REMOTE_TIMEOUT_MS = 120_000;

/** Git never prompts in the container: a missing credential fails at once. */
const noPrompt = "export GIT_TERMINAL_PROMPT=0";

export type GitRemoteAction = "fetch" | "pull" | "push";

const commands: Record<GitRemoteAction, string> = {
  fetch: `${GIT} fetch --prune`,
  pull: `${GIT} pull --ff-only`,
  // Without an upstream, the branch is pushed to origin under its own name.
  push: `if ${GIT} rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then ${GIT} push; else ${GIT} push -u origin HEAD; fi`,
};

/** Fetches, pulls or pushes; a repository without a remote is a known error. */
export async function gitRemote(
  link: Link,
  projectId: string,
  action: GitRemoteAction,
): Promise<void> {
  const remotes = await runGitOrFail(link, projectId, `${GIT} remote`);
  if (remotes.stdout.trim() === "") {
    throw new AppError("GIT_FAILED", "projects:errors.gitNoRemote");
  }
  await runGitOrFail(
    link,
    projectId,
    `${noPrompt}\n${commands[action]}`,
    REMOTE_TIMEOUT_MS,
  );
}
