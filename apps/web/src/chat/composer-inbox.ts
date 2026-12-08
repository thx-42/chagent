import {
  type Context,
  createContext,
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useContext,
  useEffect,
} from "react";

/** Texts other panels put into a conversation's message being written. */
export type ComposerInbox = {
  send(text: string): void;
  subscribe(listener: (text: string) => void): () => void;
};

/** A small bus: a panel sends a note, the composer of that conversation takes it. */
export function createComposerInbox(): ComposerInbox {
  const listeners = new Set<(text: string) => void>();
  return {
    send(text) {
      for (const listener of listeners) listener(text);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const ComposerInboxContext: Context<ComposerInbox | undefined> =
  createContext<ComposerInbox | undefined>(undefined);

/** Appends what other panels send to the draft being written, then focuses it. */
export function useComposerInbox(
  setText: Dispatch<SetStateAction<string>>,
  field: RefObject<HTMLTextAreaElement | null>,
): void {
  const inbox = useContext(ComposerInboxContext);
  useEffect(() => {
    if (inbox === undefined) return;
    return inbox.subscribe((text) => {
      setText((current) => (current === "" ? text : `${current}\n\n${text}`));
      field.current?.focus();
    });
  }, [inbox, setText, field]);
}
