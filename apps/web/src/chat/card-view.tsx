import type { Card } from "@chagent/shared";
import { ProposalForm } from "./proposal-form.tsx";

export type CardContext = {
  agentId: string | undefined;
  currentHandle: string;
  messageId: string;
  onApplied: () => void;
};

export function CardView({
  card,
  context,
}: {
  card: Card;
  context: CardContext;
}) {
  // The answers sit on the input: the message only keeps the question.
  if (card.kind === "choices") {
    return <p className="mt-1 text-md">{card.question}</p>;
  }
  if (card.applied) {
    return (
      <p role="status" className="mt-1 text-sm text-muted">
        Profil appliqué : {card.name} (@{card.handle}).
      </p>
    );
  }
  if (context.agentId === undefined) return null;
  return (
    <ProposalForm
      agentId={context.agentId}
      currentHandle={context.currentHandle}
      initial={card}
      messageId={context.messageId}
      onApplied={context.onApplied}
    />
  );
}
