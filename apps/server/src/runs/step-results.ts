import type { ModelMessage } from "ai";
import { listSkillsTool, useSkill } from "../skills/use-skill.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { shownUi, uiRefused } from "./show-ui.ts";

export type Pending = { toolCallId: string; toolName: string; input: unknown };

/** Tool calls of the last step that have no result yet. */
export function openCalls(steps: ModelMessage[]): Pending[] {
  const last = steps.at(-1);
  if (last?.role !== "assistant" || typeof last.content === "string") {
    return [];
  }
  return last.content.flatMap((part) =>
    part.type === "tool-call"
      ? [
          {
            toolCallId: part.toolCallId,
            toolName: part.toolName,
            input: part.input,
          },
        ]
      : [],
  );
}

const uiShown = "L’interface sera affichée sous ton message.";

/**
 * The results chagent gives itself, with no computer and no human: skills,
 * and what became of an interface.
 */
export async function ownResults(
  deps: ExecuteDeps,
  job: Job,
  open: Pending[],
): Promise<Map<string, string>> {
  const results = new Map<string, string>();
  const where = { ...deps, ...job };
  for (const { toolCallId, toolName, input } of open) {
    if (toolName === "list_skills") {
      results.set(toolCallId, await listSkillsTool(where));
    } else if (toolName === "use_skill") {
      results.set(toolCallId, await useSkill(where, input));
    } else if (toolName === "show_ui") {
      const shown = shownUi(input);
      const text = "card" in shown ? uiShown : uiRefused(shown.problem);
      results.set(toolCallId, text);
    }
  }
  return results;
}
