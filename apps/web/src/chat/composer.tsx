import type { ChoicesCard, Upload } from "@chagent/shared";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Attachments } from "./attachments.tsx";
import { ChoicePicker } from "./choice-picker.tsx";
import { type SuggestSource, useMentionMenu } from "./mention-menu.tsx";
import { localCommand, newThreadCommand } from "./mention-trigger.ts";
import { type Send, useDraft } from "./use-draft.ts";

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
  onAttach,
  onSkip,
  suggest,
  onCommand,
  onNewThread,
  onTemporary,
}: {
  label: string;
  /** The question waiting for an answer, if the agent offered some. */
  choices?: ChoicesCard | undefined;
  /** A request waiting for a decision; a message then explains a refusal. */
  approval?: ReactNode;
  onSend: Send;
  /** Sends a file in the thread; absent where files are not offered. */
  onAttach?: ((file: File) => Promise<Upload>) | undefined;
  /** Passes the open question (× or Échap); absent when it must be answered. */
  onSkip?: (() => Promise<void>) | undefined;
  /** Who and what / @ # $ can name; absent, the menu stays closed. */
  suggest?: SuggestSource | undefined;
  /** /usage and /stats, answered by chagent itself (D-050). */
  onCommand?: ((command: "usage" | "stats") => void) | undefined;
  /** `/new`; absent where no thread can be opened. */
  onNewThread?: ((title: string | undefined) => Promise<void>) | undefined;
  /** `/temp`; absent where no thread can be opened. */
  onTemporary?: (() => Promise<void>) | undefined;
}) {
  const draft = useDraft(choices, onSend);
  const { field, setCaret, mention, submit } = useInput(draft, suggest, {
    onCommand,
    onNewThread,
    onTemporary,
  });
  const attach = (files: File[]) => {
    if (onAttach && files.length > 0) {
      void draft.files.attach(files, onAttach, draft.setError);
    }
  };
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (mention.onKeyDown(event)) return;
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form
      className="flex flex-none flex-col gap-1 border-t border-line bg-surface px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onDragOver={(event) => {
        if (onAttach) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        attach([...event.dataTransfer.files]);
      }}
    >
      {draft.error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {draft.error}
        </p>
      )}
      {approval}
      {onSkip === undefined || approval ? null : <SkipHint onSkip={onSkip} />}
      {choices === undefined || approval ? null : (
        <ChoicePicker
          card={choices}
          picked={draft.picked}
          onPick={draft.setTicked}
        />
      )}
      <Attachments files={draft.files.attached} onRemove={draft.files.remove} />
      <div className="relative flex items-end gap-2">
        {mention.menu}
        {onAttach ? <AttachButton onPick={attach} /> : null}
        <textarea
          rows={1}
          value={draft.text}
          ref={field}
          onChange={(event) => {
            draft.setText(event.target.value);
            setCaret(event.target.selectionStart);
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={onKeyDown}
          onPaste={(event) => attach([...event.clipboardData.files])}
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
      {draft.files.uploading > 0 ? (
        <output className="text-xs text-muted">Envoi du fichier…</output>
      ) : null}
    </form>
  );
}

function AttachButton({ onPick }: { onPick: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          onPick([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Joindre un fichier"
        title="Joindre un fichier (20 Mo max)"
        onClick={() => input.current?.click()}
      >
        +
      </Button>
    </>
  );
}

/** A question waits: × or Escape passes it, and the agent is told. */
function SkipHint({ onSkip }: { onSkip: () => Promise<void> }) {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) void onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);
  return (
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
  );
}

/** The text field's caret, its / @ # $ menu and what Enter does. */
function useInput(
  draft: ReturnType<typeof useDraft>,
  suggest: SuggestSource | undefined,
  {
    onCommand,
    onNewThread,
    onTemporary,
  }: Pick<
    Parameters<typeof Composer>[0],
    "onCommand" | "onNewThread" | "onTemporary"
  >,
) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const mention = useMentionMenu({
    source: suggest,
    text: draft.text,
    caret,
    onApply(next, pick) {
      draft.setText(next.text);
      if (pick) draft.addPick(pick);
      setCaret(next.caret);
      requestAnimationFrame(() =>
        field.current?.setSelectionRange(next.caret, next.caret),
      );
    },
  });
  /** The typed command stays until the thread exists. */
  async function open(create: () => Promise<void>): Promise<void> {
    draft.setError(undefined);
    try {
      await create();
      draft.setText("");
    } catch (failure) {
      draft.setError(
        failure instanceof ApiError
          ? failure.message
          : "Le fil n’a pas pu être créé. Réessayez.",
      );
    }
  }
  function submit(): void {
    const created = newThreadCommand(draft.text);
    if (created && onNewThread) {
      void open(() => onNewThread(created.title));
      return;
    }
    if (draft.text.trim() === "/temp" && onTemporary) {
      void open(onTemporary);
      return;
    }
    const command = localCommand(draft.text);
    if (command && onCommand) {
      onCommand(command);
      draft.setText("");
      return;
    }
    void draft.submit();
  }
  return { field, setCaret, mention, submit };
}
