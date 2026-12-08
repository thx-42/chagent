import type { ChoicesCard, Message, Upload } from "@chagent/shared";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Attachments } from "./attachments.tsx";
import { ChoicePicker } from "./choice-picker.tsx";
import { useComposerInbox } from "./composer-inbox.ts";
import { type SuggestSource, useMentionMenu } from "./mention-menu.tsx";
import { localCommand, newThreadCommand } from "./mention-trigger.ts";
import { type Reply, type SendWith, useSendFlow } from "./send-flow.tsx";
import { useDraft } from "./use-draft.ts";

function placeholder(
  label: string,
  choices: ChoicesCard | undefined,
  approving: boolean,
): string {
  if (approving) return i18n.t("chat:composer.refusalPlaceholder");
  return choices
    ? i18n.t("chat:composer.replyPlaceholder")
    : i18n.t("chat:composer.placeholder", { label });
}

export function Composer({
  label,
  choices,
  approval,
  onSend,
  reply,
  onReply = () => undefined,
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
  onSend: SendWith;
  /** The message being answered, picked by a right click. */
  reply?: Reply | undefined;
  onReply?: (message: Message | undefined) => void;
  /** Sends a file in the thread; absent where files are not offered. */
  onAttach?: ((file: File) => Promise<Upload>) | undefined;
  /** Passes the open question (× or Escape); absent when it must be answered. */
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
  const { t } = useTranslation("chat");
  const flow = useSendFlow({ onSend, reply, onReply });
  const draft = useDraft(choices, flow.send);
  const { field, setCaret, mention, submit } = useInput(draft, suggest, {
    onCommand,
    onNewThread,
    onTemporary,
  });
  useComposerInbox(draft.setText, field);
  const attach = (files: File[]) => {
    if (onAttach && files.length > 0) {
      void draft.files.attach(files, onAttach, draft.setError);
    }
  };
  const onKeyDown = keyHandler({
    menu: mention.onKeyDown,
    submit,
    ...(reply && { dropReply: () => onReply(undefined) }),
  });
  return (
    <form
      className="mx-auto flex w-full max-w-[808px] flex-none flex-col gap-1 px-6 pb-[calc(20px+env(safe-area-inset-bottom))] pt-1"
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
      {flow.panel}
      <div className="relative rounded-lg border border-line-2 bg-surface px-3 pb-2.5 pt-3 focus-within:shadow-[0_0_0_3px_var(--accent-soft)]">
        {mention.menu}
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
          className="block max-h-60 min-h-[26px] w-full resize-none bg-transparent px-1.5 pb-2 text-[14.5px] leading-normal text-ink outline-none placeholder:text-ink-3"
        />
        <div className="flex items-center gap-1.5">
          {onAttach ? <AttachButton onPick={attach} /> : null}
          <span className="flex-1" />
          <SendButton ready={draft.ready} />
        </div>
      </div>
      {draft.files.uploading > 0 ? (
        <output className="text-xs text-ink-3">
          {t("composer.uploading")}
        </output>
      ) : null}
    </form>
  );
}

/** The arrow that sends, a light key. */
function SendButton({ ready }: { ready: boolean }) {
  const { t } = useTranslation("chat");
  return (
    <Button
      type="submit"
      size="icon"
      aria-label={t("composer.send")}
      disabled={!ready}
      className="rounded-[10px] md:size-9"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    </Button>
  );
}

/** Enter sends, Escape gives up the reply; the / @ # $ menu comes first. */
function keyHandler(input: {
  menu: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  submit: () => void;
  dropReply?: () => void;
}) {
  return (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (input.menu(event)) return;
    if (event.key === "Escape" && input.dropReply) {
      event.preventDefault();
      input.dropReply();
      return;
    }
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      input.submit();
    }
  };
}

function AttachButton({ onPick }: { onPick: (files: File[]) => void }) {
  const { t } = useTranslation("chat");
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
        aria-label={t("composer.attach")}
        title={t("composer.attachTitle")}
        onClick={() => input.current?.click()}
        className="text-ink-2"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.7}
          strokeLinecap="round"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Button>
    </>
  );
}

/** A question waits: × or Escape passes it, and the agent is told. */
function SkipHint({ onSkip }: { onSkip: () => Promise<void> }) {
  const { t } = useTranslation("chat");
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) void onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);
  return (
    <div className="flex items-center justify-between gap-2 text-xs text-ink-3">
      <span>{t("composer.skipHint")}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("composer.skip")}
        title={t("composer.skipTitle")}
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
  const pendingCaret = useRef<number | null>(null);
  const mention = useMentionMenu({
    source: suggest,
    text: draft.text,
    caret,
    onApply(next, pick) {
      draft.setText(next.text);
      if (pick) draft.addPick(pick);
      setCaret(next.caret);
      pendingCaret.current = next.caret;
    },
  });
  // Placed right after the new text renders, before any further key: a later
  // frame would pull back the caret past what was typed meanwhile.
  useLayoutEffect(() => {
    const at = pendingCaret.current;
    if (at === null) return;
    pendingCaret.current = null;
    field.current?.setSelectionRange(at, at);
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
          : i18n.t("chat:composer.createFailed"),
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
