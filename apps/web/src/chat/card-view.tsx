import type { Card, ChoicesCard } from "@chagent/shared";
import { useState } from "react";
import { Button } from "../ui/button.tsx";
import { ProposalForm } from "./proposal-form.tsx";

export type CardContext = {
  /** The latest message of the thread: older questions are closed. */
  open: boolean;
  agentId: string | undefined;
  currentHandle: string;
  messageId: string;
  answer: (bodyMd: string) => Promise<void>;
  onApplied: () => void;
};

function toggled(picked: string[], option: string, multiple: boolean) {
  if (picked.includes(option)) return picked.filter((item) => item !== option);
  return multiple ? [...picked, option] : [option];
}

function Choices({
  card,
  context,
}: {
  card: ChoicesCard;
  context: CardContext;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      await context.answer(picked.join(", "));
    } finally {
      setSending(false);
    }
  }

  return (
    <fieldset disabled={!context.open || sending} className="mt-1">
      <legend className="mb-2 text-md">{card.question}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {card.options.map((option) => (
          <label
            key={option}
            className="flex min-h-[var(--touch)] cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm font-semibold has-checked:border-accent has-disabled:cursor-default md:min-h-9"
          >
            <input
              type={card.multiple ? "checkbox" : "radio"}
              checked={picked.includes(option)}
              onChange={() =>
                setPicked((now) => toggled(now, option, card.multiple))
              }
              className="accent-accent"
            />
            {option}
          </label>
        ))}
        {context.open ? (
          <Button onClick={() => void send()} disabled={picked.length === 0}>
            Valider
          </Button>
        ) : null}
      </div>
    </fieldset>
  );
}

export function CardView({
  card,
  context,
}: {
  card: Card;
  context: CardContext;
}) {
  if (card.kind === "choices") {
    return <Choices card={card} context={context} />;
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
