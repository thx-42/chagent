import type { ProjectProblems } from "@chagent/shared";
import type { SpawnerLink } from "../computers/link.ts";
import { parseProblems } from "./problems-parse.ts";

type Link = Pick<SpawnerLink, "request">;

/** A whole type check of a large project takes time; past that, what was printed is read. */
const CHECK_TIMEOUT_MS = 120_000;

/** Runs the check command in /workspace and reads the problems it printed. */
export async function projectProblems(
  link: Link,
  projectId: string,
  command: string,
): Promise<ProjectProblems> {
  const result = await link.request({
    type: "project.exec",
    projectId,
    command,
    timeoutMs: CHECK_TIMEOUT_MS,
  });
  const read = parseProblems(`${result.stdout}\n${result.stderr}`);
  return { command, ...read, timedOut: result.timedOut };
}
