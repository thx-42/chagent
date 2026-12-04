import { type KeyboardEvent, useState } from "react";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";

function errorMessage(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return "L’envoi a échoué. Vérifiez votre connexion puis réessayez.";
}

export function Composer({
  label,
  onSend,
}: {
  label: string;
  onSend: (bodyMd: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  async function submit(): Promise<void> {
    const bodyMd = text.trim();
    if (bodyMd.length === 0 || sending) return;
    setSending(true);
    setError(undefined);
    try {
      await onSend(bodyMd);
      setText("");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <form
      className="flex flex-none flex-col gap-1 border-t border-line bg-surface px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          rows={1}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          aria-label={label}
          placeholder={`${label}…`}
          className="min-h-[var(--touch)] w-full resize-none rounded-md border border-line bg-sunken px-3 py-2 text-md text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Envoyer"
          disabled={sending || text.trim().length === 0}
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
