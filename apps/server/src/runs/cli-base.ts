import type { AgentFile } from "@chagent/shared";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { workspaceSkills } from "../skills/use-skill.ts";
import { interruptedNote } from "./cli-prompt.ts";
import type { ExecuteDeps, Job, RunMcp } from "./execute.ts";
import { unreachableNote } from "./mcp-run.ts";
import { mentionedExtras } from "./mentioned.ts";

/** What a CLI turn's prompt is built from, whatever the subscription. */
export async function cliBase(
  deps: ExecuteDeps,
  job: Job,
  input: { file: AgentFile; answer: string | undefined; mcp: RunMcp },
) {
  const { mcp, ...rest } = input;
  return {
    ...job,
    ...rest,
    instructionNote: unreachableNote(
      mcp.unreachable,
      workspaceLocale(deps.db, job.workspaceId),
    ),
    note: interruptedNote(deps.db, job),
    skills: await workspaceSkills({ ...deps, ...job }),
    extras: await mentionedExtras({ ...deps, ...job }, job.threadId),
  };
}
