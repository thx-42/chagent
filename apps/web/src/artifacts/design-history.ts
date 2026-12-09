export type History = {
  /** Versions to restore, the last one first to come back. */
  undo: number[];
  redo: number[];
  /** The latest version the editor knows of. */
  current: number | undefined;
};

export type HistoryEvent =
  | { kind: "edited" | "undone" | "redone"; to: number }
  | { kind: "seen"; version: number };

export const emptyHistory: History = { undo: [], redo: [], current: undefined };

/**
 * The undo and redo stacks of a session. A retouch pushes the version it
 * left; undoing and redoing restore one and make a new version each. A
 * version that comes from elsewhere (the agent) empties both stacks.
 */
export function nextHistory(history: History, event: HistoryEvent): History {
  const { undo, redo, current } = history;
  const left = current === undefined ? [] : [current];
  switch (event.kind) {
    case "edited":
      return { undo: [...undo, ...left], redo: [], current: event.to };
    case "undone":
      return {
        undo: undo.slice(0, -1),
        redo: [...redo, ...left],
        current: event.to,
      };
    case "redone":
      return {
        undo: [...undo, ...left],
        redo: redo.slice(0, -1),
        current: event.to,
      };
    case "seen":
      if (current === undefined) return { ...history, current: event.version };
      return event.version > current
        ? { undo: [], redo: [], current: event.version }
        : history;
  }
}

const typing = /^(input|textarea|select)$/i;

/** Whether a key press happens in a field: shortcuts leave it alone. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (typing.test(target.tagName) || target.isContentEditable)
  );
}
