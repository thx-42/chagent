import {
  gitCheckoutSchema,
  gitCommitBodySchema,
  gitPathsSchema,
} from "@felis/shared";
import { AppError } from "../errors.ts";
import { shellQuote } from "./project-clone.ts";
import {
  GIT,
  GIT_PATHS,
  gitFailed,
  type Link,
  runGit,
  runGitOrFail,
} from "./project-git-exec.ts";

function quotedPaths(paths: string[]): string {
  return gitPathsSchema.parse({ paths }).paths.map(shellQuote).join(" ");
}

/** Stages files as they are now: changes, new files and deletions. */
export async function gitStage(
  link: Link,
  projectId: string,
  paths: string[],
): Promise<void> {
  await runGitOrFail(
    link,
    projectId,
    `${GIT_PATHS} add -A -- ${quotedPaths(paths)}`,
  );
}

/** Takes files back out of the index; before the first commit, there is no HEAD to restore from. */
export async function gitUnstage(
  link: Link,
  projectId: string,
  paths: string[],
): Promise<void> {
  const quoted = quotedPaths(paths);
  await runGitOrFail(
    link,
    projectId,
    `if ${GIT} rev-parse -q --verify HEAD >/dev/null; then ${GIT_PATHS} restore --staged -- ${quoted}; else ${GIT_PATHS} rm --cached -r -q -- ${quoted}; fi`,
  );
}

/** Commits what is staged; the message goes through a file, never through the command line. */
export async function gitCommit(
  link: Link,
  projectId: string,
  message: string,
): Promise<{ hash: string }> {
  const body = gitCommitBodySchema.parse({ message });
  const result = await runGit(
    link,
    projectId,
    [
      `tmp=$(mktemp) || exit 1`,
      `printf %s ${shellQuote(body.message)} > "$tmp"`,
      `${GIT} commit -q -F "$tmp"`,
      `code=$?`,
      `rm -f "$tmp"`,
      `[ $code -eq 0 ] || exit $code`,
      `${GIT} rev-parse HEAD`,
    ].join("\n"),
  );
  if (result.exitCode !== 0) {
    if (
      /nothing (added )?to commit|no changes added to commit/.test(
        `${result.stdout}\n${result.stderr}`,
      )
    ) {
      throw new AppError(
        "GIT_NOTHING_TO_COMMIT",
        "projects:errors.gitNothingToCommit",
      );
    }
    throw gitFailed(result);
  }
  const hash = result.stdout.trim().split("\n").at(-1) ?? "";
  if (!/^[0-9a-f]{40,64}$/.test(hash)) throw gitFailed(result);
  return { hash };
}

/** Switches branch, creating it from HEAD when asked; Git refuses to overwrite changes. */
export async function gitCheckout(
  link: Link,
  projectId: string,
  checkout: { branch: string; create: boolean },
): Promise<void> {
  const { branch, create } = gitCheckoutSchema.parse(checkout);
  // The name never starts with `-`: no option can slip in.
  await runGitOrFail(
    link,
    projectId,
    `${GIT} switch ${create ? "-c " : ""}${shellQuote(branch)}`,
  );
}
