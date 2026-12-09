import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { apiVoid } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";

function useDiscard(agentId: string, onDiscarded: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiVoid(`/api/agents/${encodeURIComponent(agentId)}/birth`),
    onSuccess: async () => {
      // Leave first: what is on screen belongs to an agent that is gone.
      onDiscarded();
      await queryClient.invalidateQueries();
    },
  });
}

/** Gives a birth up, after saying what goes with it. */
export function DiscardButton({
  agentId,
  onDiscarded,
}: {
  agentId: string;
  onDiscarded: () => void;
}) {
  const { t } = useTranslation("birth");
  const [asked, setAsked] = useState(false);
  const discard = useDiscard(agentId, onDiscarded);
  if (!asked) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="self-center text-ink-3"
        onClick={() => setAsked(true)}
      >
        {t("discard.ask")}
      </Button>
    );
  }
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-md border border-danger bg-surface p-3 text-sm shadow-[var(--shadow-pop)]"
    >
      <p>{t("discard.warning")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          disabled={discard.isPending}
          onClick={() => discard.mutate()}
        >
          {t("discard.confirm")}
        </Button>
        <Button variant="secondary" onClick={() => setAsked(false)}>
          {t("discard.keep")}
        </Button>
      </div>
      {discard.error === null ? null : (
        <p className="text-danger">{discard.error.message}</p>
      )}
    </div>
  );
}
