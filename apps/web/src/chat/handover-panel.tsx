import type { HandoverOutcome } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useComputerControl } from "../computer/queries.ts";
import { Button } from "../ui/button.tsx";
import type { HandoverCard } from "./open-cards.ts";

/**
 * An agent hands its computer over: the human takes the screen, does what the
 * agent could not, then says whether it worked and the run carries on.
 */
export function HandoverPanel({
  card,
  agentId,
  agentName,
  onAnswer,
}: {
  card: HandoverCard;
  agentId: string | undefined;
  agentName: string;
  onAnswer: (outcome: HandoverOutcome) => Promise<void>;
}) {
  const { t } = useTranslation("chat");
  const navigate = useNavigate();
  const control = useComputerControl(agentId ?? "");
  const [busy, setBusy] = useState(false);

  async function answer(outcome: HandoverOutcome): Promise<void> {
    setBusy(true);
    try {
      if (agentId !== undefined) control.mutate({ action: "give" });
      await onAnswer(outcome);
    } finally {
      setBusy(false);
    }
  }

  function take(): void {
    if (agentId === undefined) return;
    control.mutate({ action: "take" });
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, screen: agentId }),
    });
  }

  return (
    <section
      aria-label={t("handover.label")}
      className="mb-1 grid gap-2 rounded-sm border border-l-4 border-line border-l-warn bg-bg p-3"
    >
      <p className="text-sm font-bold text-warn">
        {t("handover.title", { name: agentName })}
      </p>
      <p className="text-sm">{card.reason}</p>
      {card.url === undefined ? null : (
        <p className="truncate font-mono text-xs text-muted">
          {t("handover.url", { url: card.url })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {agentId === undefined ? null : (
          <Button disabled={busy} onClick={take}>
            {t("handover.take")}
          </Button>
        )}
        <Button
          variant={agentId === undefined ? "primary" : "secondary"}
          disabled={busy}
          onClick={() => void answer("done")}
        >
          {t("handover.done")}
        </Button>
        <Button
          variant="secondary"
          className="text-danger"
          disabled={busy}
          onClick={() => void answer("failed")}
        >
          {t("handover.failed")}
        </Button>
      </div>
    </section>
  );
}
