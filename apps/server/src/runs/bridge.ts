import type { AgentHeader, Card } from "@chagent/shared";
import { listSkillsTool, useSkill } from "../skills/use-skill.ts";
import { isComputerTool } from "./computer-tools.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { reportActivity } from "./journal.ts";
import { actOnCall } from "./loop.ts";
import { pauseRun, postText } from "./pause.ts";
import { shownUi, uiRefused } from "./show-ui.ts";
import { secondCard } from "./step-results.ts";
import { callOf } from "./tool-calls.ts";
import { askUserInput, cardFromCall, isCardTool } from "./tools.ts";

/** A call of one of our tools, made by a subscription CLI (D-040, D-041). */
export type CliToolCall = { callId: string; toolName: string; input: unknown };

/** What a CLI turn keeps between its tool calls. */
export type CliTurn = {
  job: Job;
  header: AgentHeader;
  signal: AbortSignal;
  /** The first card the agent proposed; it ends the turn's message. */
  card?: Card | undefined;
};

const cardShown =
  "La carte est affichée sous ton message. Termine ton tour maintenant : l’humain répondra en cliquant.";
const cardRefused =
  "Carte refusée : réponses mal formées ou outil non permis. Corrige l’appel ou écris ta question.";

/** Waits for a human, the turn staying open; returns the answer, if any. */
async function waitForHuman(deps: ExecuteDeps, turn: CliTurn) {
  deps.notify(turn.job.workspaceId);
  return deps.wakeups.wait(turn.job.runId, turn.signal);
}

async function askUser(deps: ExecuteDeps, turn: CliTurn, input: unknown) {
  const question = askUserInput.safeParse(input);
  if (!question.success) {
    return `Question mal formée : ${question.error.message}`;
  }
  const { options = [], multiple = false } = question.data;
  pauseRun(deps.db, turn.job, {
    question: question.data.question,
    ...(options.length > 0 && {
      card: {
        kind: "choices",
        question: question.data.question,
        options,
        multiple,
      },
    }),
  });
  const answer = await waitForHuman(deps, turn);
  return answer ?? "L’humain n’a pas répondu ; continue sans sa réponse.";
}

async function useComputer(
  deps: ExecuteDeps,
  turn: CliTurn,
  call: CliToolCall,
) {
  const { toolName } = call;
  if (!isComputerTool(toolName)) return `Outil inconnu : ${toolName}.`;
  // What the agent wrote before acting shows above the action.
  postText(deps.db, turn.job);
  const row = await actOnCall(deps, turn.job, turn.header, {
    toolCallId: call.callId,
    toolName,
    input: call.input,
  });
  if (row.verdict === "ask") {
    pauseRun(deps.db, turn.job);
    await waitForHuman(deps, turn);
  }
  const settled = callOf(deps.db, row.id);
  return settled?.resultText ?? "L’action n’a rendu aucun résultat.";
}

/**
 * Runs one of our tools for a CLI and returns the text the model reads back:
 * the same permissions, journal and approvals as the AI SDK loop.
 */
export async function runCliTool(
  deps: ExecuteDeps,
  turn: CliTurn,
  call: CliToolCall,
): Promise<string> {
  turn.signal.throwIfAborted();
  reportActivity(deps, turn.job, call.toolName);
  try {
    return await dispatch(deps, turn, call);
  } finally {
    reportActivity(deps, turn.job, null);
  }
}

async function dispatch(
  deps: ExecuteDeps,
  turn: CliTurn,
  call: CliToolCall,
): Promise<string> {
  if (call.toolName === "ask_user") return askUser(deps, turn, call.input);
  if (call.toolName === "list_skills") {
    return listSkillsTool({ ...deps, ...turn.job });
  }
  if (call.toolName === "use_skill") {
    return useSkill({ ...deps, ...turn.job }, call.input);
  }
  const agent = {
    memberId: turn.job.agentMemberId,
    appearance: turn.header.appearance,
  };
  if (isCardTool(call.toolName)) {
    const card = cardFromCall(call, agent);
    if (!card && call.toolName === "show_ui") {
      const shown = shownUi(call.input);
      if ("problem" in shown) return uiRefused(shown.problem);
    }
    if (!card) return cardRefused;
    if (turn.card) return secondCard;
    turn.card = card;
    return cardShown;
  }
  return useComputer(deps, turn, call);
}
