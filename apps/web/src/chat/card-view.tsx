import type { Card } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { HtmlCardView } from "./html-card.tsx";
import { ProposalForm } from "./proposal-form.tsx";
import { UiCardView } from "./ui-card.tsx";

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
  const { t } = useTranslation("chat");
  // The answers sit on the input: the message only keeps the question.
  if (card.kind === "choices") {
    return <p className="mt-1 text-md">{card.question}</p>;
  }
  if (card.kind === "ui") {
    return <UiCardView card={card} messageId={context.messageId} />;
  }
  if (card.kind === "html") {
    return <HtmlCardView card={card} messageId={context.messageId} />;
  }
  if (card.applied) {
    return (
      <p role="status" className="mt-1 text-sm text-muted">
        {t("cardView.applied", { name: card.name, handle: card.handle })}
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
