import type { SpawnerResult } from "@felis/shared";
import type { SpawnerLink } from "../computers/link.ts";
import { AppError } from "../errors.ts";

export type Link = Pick<SpawnerLink, "request">;
export type GitResult = SpawnerResult<"project.exec">;

const GIT_TIMEOUT_MS = 20_000;
const DETAIL_LENGTH = 300;

/** Git with paths printed as they are (accents included), not octal-escaped. */
export const GIT = "git -c core.quotepath=off";

/** Git for a command given paths: `app/[id]/page.tsx` is a file, not a pattern. */
export const GIT_PATHS = `${GIT} --literal-pathspecs`;

/** Runs a shell command in /workspace; a folder without a repository is a known error. */
export async function runGit(
  link: Link,
  projectId: string,
  command: string,
  timeoutMs = GIT_TIMEOUT_MS,
): Promise<GitResult> {
  const result = await link.request({
    type: "project.exec",
    projectId,
    command,
    timeoutMs,
  });
  if (/not a git repository/i.test(result.stderr)) {
    throw new AppError("GIT_NO_REPOSITORY", "projects:errors.gitNoRepository");
  }
  return result;
}

/** Git refused: its first line of explanation goes to the person. */
export function gitFailed(result: GitResult): AppError {
  const line =
    `${result.stderr}\n${result.stdout}`
      .split("\n")
      .map((text) => text.trim())
      .find((text) => text !== "") ?? `exit ${result.exitCode}`;
  return new AppError("GIT_FAILED", "projects:errors.gitFailed", {
    params: { detail: line.slice(0, DETAIL_LENGTH) },
  });
}

/** Runs a command that must succeed. */
export async function runGitOrFail(
  link: Link,
  projectId: string,
  command: string,
  timeoutMs = GIT_TIMEOUT_MS,
): Promise<GitResult> {
  const result = await runGit(link, projectId, command, timeoutMs);
  if (result.exitCode !== 0) throw gitFailed(result);
  return result;
}
