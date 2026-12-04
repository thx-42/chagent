import type { AgentFile } from "@chagent/shared";
import { workspaceSkills } from "../skills/use-skill.ts";
import { interruptedNote } from "./cli-prompt.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { mentionedExtras } from "./mentioned.ts";

/** What a CLI turn's prompt is built from, whatever the subscription. */
export async function cliBase(
  deps: ExecuteDeps,
  job: Job,
  input: { file: AgentFile; answer: string | undefined },
) {
  return {
    ...job,
    ...input,
    note: interruptedNote(deps.db, job.runId),
    skills: await workspaceSkills({ ...deps, ...job }),
    extras: await mentionedExtras({ ...deps, ...job }, job.threadId),
  };
}
