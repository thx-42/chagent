import type { ChoicesCard } from "@chagent/shared";
import { type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { ChoicePicker, replyBody } from "./choice-picker.tsx";

function errorMessage(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return "L’envoi a échoué. Vérifiez votre connexion puis réessayez.";
}

function useDraft(
  choices: ChoicesCard | undefined,
  onSend: (bodyMd: string) => Promise<void>,
) {
  const [text, setText] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  // Ticks only count for the question they were made on.
  const picked = ticked.filter((item) => choices?.options.includes(item));
  const bodyMd = replyBody(picked, text);

  async function submit(): Promise<void> {
    if (bodyMd.length === 0 || sending) return;
    setSending(true);
    setError(undefined);
    try {
      await onSend(bodyMd);
      setText("");
      setTicked([]);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSending(false);
    }
  }

  const ready = !sending && bodyMd.length > 0;
  return { text, setText, picked, setTicked, error, ready, submit };
}

function placeholder(
  label: string,
  choices: ChoicesCard | undefined,
  approving: boolean,
): string {
  if (approving) return "Ou explique pourquoi tu refuses…";
  return choices ? "Ou réponds avec tes mots…" : `${label}…`;
}

export function Composer({
  label,
  choices,
  approval,
  onSend,
  onSkip,
}: {
  label: string;
  /** The question waiting for an answer, if the agent offered some. */
  choices?: ChoicesCard | undefined;
  /** A request waiting for a decision; a message then explains a refusal. */
  approval?: ReactNode;
  onSend: (bodyMd: string) => Promise<void>;
  /** Passes the open question (× or Échap); absent when it must be answered. */
  onSkip?: (() => Promise<void>) | undefined;
}) {
  const draft = useDraft(choices, onSend);
  useEffect(() => {
    if (!onSkip) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) void onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void draft.submit();
    }
  }

  return (
    <form
      className="flex flex-none flex-col gap-1 border-t border-line bg-surface px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        void draft.submit();
      }}
    >
      {draft.error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {draft.error}
        </p>
      )}
      {approval}
      {onSkip === undefined || approval ? null : (
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span>
            Une question t’attend. Échap pour la passer : l’agent le saura.
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Passer la question"
            title="Passer la question (Échap)"
            onClick={() => void onSkip()}
          >
            ×
          </Button>
        </div>
      )}
      {choices === undefined || approval ? null : (
        <ChoicePicker
          card={choices}
          picked={draft.picked}
          onPick={draft.setTicked}
        />
      )}
      <div className="flex items-end gap-2">
        <textarea
          rows={1}
          value={draft.text}
          onChange={(event) => draft.setText(event.target.value)}
          onKeyDown={onKeyDown}
          aria-label={label}
          placeholder={placeholder(label, choices, approval !== undefined)}
          className="min-h-[var(--touch)] w-full resize-none rounded-md border border-line bg-sunken px-3 py-2 text-md text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Envoyer"
          disabled={!draft.ready}
        >
          ↑
        </Button>
      </div>
      <p className="text-xs text-muted">
        Entrée envoie · Maj+Entrée saute une ligne
      </p>
    </form>
  );
}
