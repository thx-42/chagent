import {
  type Context,
  createContext,
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useContext,
  useEffect,
} from "react";

/** A note kept above the message being written: shown as a label, sent as text. */
export type InboxChip = { label: string; text: string };

/** What other panels put into a conversation's message being written. */
export type ComposerInbox = {
  /** Plain text, added to the message itself. */
  send(text: string): void;
  /** A labelled note, kept beside the message and sent with it (D-187). */
  attach(chip: InboxChip): void;
  subscribe(listener: (text: string) => void): () => void;
  subscribeChips(listener: (chip: InboxChip) => void): () => void;
};

/** A small bus: a panel sends a note, the composer of that conversation takes it. */
export function createComposerInbox(): ComposerInbox {
  const listeners = new Set<(text: string) => void>();
  const chipListeners = new Set<(chip: InboxChip) => void>();
  return {
    send(text) {
      for (const listener of listeners) listener(text);
    },
    attach(chip) {
      for (const listener of chipListeners) listener(chip);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    subscribeChips(listener) {
      chipListeners.add(listener);
      return () => {
        chipListeners.delete(listener);
      };
    },
  };
}

export const ComposerInboxContext: Context<ComposerInbox | undefined> =
  createContext<ComposerInbox | undefined>(undefined);

/** The inbox of the conversation this panel sits beside, if it has one. */
export function useInbox(): ComposerInbox | undefined {
  return useContext(ComposerInboxContext);
}

/** Takes what other panels send: text into the draft, labelled notes beside it. */
export function useComposerInbox(
  setText: Dispatch<SetStateAction<string>>,
  field: RefObject<HTMLTextAreaElement | null>,
  addChip: (chip: InboxChip) => void,
): void {
  const inbox = useContext(ComposerInboxContext);
  useEffect(() => {
    if (inbox === undefined) return;
    const offText = inbox.subscribe((text) => {
      setText((current) => (current === "" ? text : `${current}\n\n${text}`));
      field.current?.focus();
    });
    const offChips = inbox.subscribeChips((chip) => {
      addChip(chip);
      field.current?.focus();
    });
    return () => {
      offText();
      offChips();
    };
  }, [inbox, setText, field, addChip]);
}
