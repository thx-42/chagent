import type { AgentAppearance } from "@chagent/shared";
import type { ModelMessage } from "ai";
import { listSkillsTool, useSkill } from "../skills/use-skill.ts";
import { isComputerTool } from "./computer-tools.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { shownUi, uiRefused } from "./show-ui.ts";
import { cardFromCall, isCardTool } from "./tools.ts";

export type Pending = { toolCallId: string; toolName: string; input: unknown };

type CardAgent = { memberId: string; appearance: AgentAppearance };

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

export const secondCard =
  "Une seule carte par message : celle-ci n’est pas affichée, une autre l’est déjà.";
const cardShown = "La carte sera affichée sous ton message.";
const cardRefused = "Carte refusée : appel mal formé ou outil non permis.";

/** The first valid card a run proposed: the one its message will carry. */
export function firstCard(steps: ModelMessage[], agent: CardAgent) {
  for (let end = 1; end <= steps.length; end += 1) {
    for (const call of openCalls(steps.slice(0, end))) {
      const card = cardFromCall(call, agent);
      if (card) return { callId: call.toolCallId, card };
    }
  }
  return undefined;
}

function cardResult(call: Pending, steps: ModelMessage[], agent: CardAgent) {
  const kept = firstCard(steps, agent)?.callId;
  if (kept === call.toolCallId) return cardShown;
  // Nothing to fix once the message has its card.
  if (kept !== undefined) return secondCard;
  if (call.toolName !== "show_ui") return cardRefused;
  const shown = shownUi(call.input);
  return "problem" in shown ? uiRefused(shown.problem) : cardRefused;
}

/**
 * The results chagent gives itself, with no computer and no human: skills,
 * cards, and calls of tools it does not have. Only the computer and `ask_user`
 * are left open, so that no run waits for something nobody can give.
 */
export async function ownResults(
  deps: ExecuteDeps,
  job: Job,
  steps: ModelMessage[],
  agent: CardAgent,
): Promise<Map<string, string>> {
  const results = new Map<string, string>();
  const where = { ...deps, ...job };
  for (const call of openCalls(steps)) {
    const { toolCallId, toolName, input } = call;
    if (toolName === "ask_user" || isComputerTool(toolName)) continue;
    if (toolName === "list_skills") {
      results.set(toolCallId, await listSkillsTool(where));
    } else if (toolName === "use_skill") {
      results.set(toolCallId, await useSkill(where, input));
    } else if (isCardTool(toolName)) {
      results.set(toolCallId, cardResult(call, steps, agent));
    } else {
      results.set(toolCallId, `Outil inconnu : ${toolName}.`);
    }
  }
  return results;
}
