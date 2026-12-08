import type { ProjectTasks } from "@chagent/shared";
import { z } from "zod";
import { shellQuote } from "./project-clone.ts";
import { type Link, runGit } from "./project-git-exec.ts";

const TASK_LIMIT = 30;
const safeName = /^[A-Za-z0-9][A-Za-z0-9:_./-]{0,99}$/;

/** What `mise tasks ls --json` prints for each task; the rest of it is not used. */
const listedSchema = z.array(
  z.object({
    name: z.string(),
    description: z.string().optional(),
  }),
);

/**
 * The tasks of the project's `mise.toml` (or `.mise.toml`), to run from the
 * terminal (D-182). No mise, no file or an unreadable answer means no task.
 */
export async function projectTasks(
  link: Link,
  projectId: string,
): Promise<ProjectTasks["tasks"]> {
  const done = await runGit(
    link,
    projectId,
    "mise tasks ls --json 2>/dev/null || true",
    15_000,
  );
  let listed: z.infer<typeof listedSchema>;
  try {
    listed = listedSchema.parse(JSON.parse(done.stdout.trim() || "[]"));
  } catch {
    // Not JSON, or not the shape expected: an old mise, or none at all.
    return [];
  }
  return listed
    .filter((task) => safeName.test(task.name))
    .slice(0, TASK_LIMIT)
    .map((task) => ({
      name: task.name,
      description: (task.description ?? "").slice(0, 200),
      command: `mise run ${shellQuote(task.name)}`,
    }));
}
