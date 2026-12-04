import {
  type AgentAppearance,
  agentAppearanceSchema,
  type Message,
} from "@chagent/shared";

/** The cat as the conversation has shaped it so far. */
export function previewAppearance(
  current: AgentAppearance,
  messages: readonly Message[],
): AgentAppearance {
  const changes = messages.flatMap((message) => {
    const card = message.card;
    if (card?.kind !== "choices" && card?.kind !== "profile") return [];
    return Object.entries(card.appearance ?? {});
  });
  return agentAppearanceSchema.parse({
    ...current,
    ...Object.fromEntries(changes.filter(([, value]) => value !== undefined)),
  });
}

export type Answer = { question: string; answer: string };

/** What was asked with choices, and what the human replied. */
export function givenAnswers(messages: readonly Message[]): Answer[] {
  return messages.flatMap((message, index) => {
    const reply = messages[index + 1];
    if (message.card?.kind !== "choices" || reply === undefined) return [];
    if (reply.authorMemberId === message.authorMemberId) return [];
    return [{ question: message.card.question, answer: reply.bodyMd }];
  });
}
