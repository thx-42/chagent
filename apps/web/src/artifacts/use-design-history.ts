import { z } from "@felis/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { api } from "../lib/api.ts";
import {
  emptyHistory,
  type History,
  type HistoryEvent,
  isTyping,
  nextHistory,
} from "./design-history.ts";

const restored = z.object({
  artifact: z.object({ version: z.number().int().positive() }),
});

/** ⌘Z and ⇧⌘Z, outside the fields that have their own. */
function useUndoKeys(busy: boolean, undo: () => void, redo: () => void) {
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "z" ||
        !(event.metaKey || event.ctrlKey)
      ) {
        return;
      }
      if (isTyping(event.target)) return;
      event.preventDefault();
      if (!busy) (event.shiftKey ? redo : undo)();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [busy, undo, redo]);
}

/**
 * Undo and redo of a design's hand retouches in this session: each restores
 * a version through the existing route, which makes a new one (D-135).
 */
export function useDesignHistory(
  artifactId: string,
  version: number | undefined,
) {
  const client = useQueryClient();
  const [history, dispatch] = useReducer(
    (state: History, event: HistoryEvent) => nextHistory(state, event),
    emptyHistory,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const latest = useRef(history);
  latest.current = history;
  const shown = useRef(version);
  shown.current = version;
  useEffect(() => {
    if (version !== undefined) dispatch({ kind: "seen", version });
  }, [version]);

  const edited = useCallback(
    (to: number) => dispatch({ kind: "edited", to }),
    [],
  );
  const move = useCallback(
    async (kind: "undone" | "redone") => {
      const stack =
        kind === "undone" ? latest.current.undo : latest.current.redo;
      const target = stack.at(-1);
      if (target === undefined) return;
      setBusy(true);
      try {
        const result = await api(
          `/api/artifacts/${encodeURIComponent(artifactId)}/restore`,
          restored,
          // Refused if the design changed elsewhere: going back would erase it.
          {
            body: {
              version: target,
              ...(shown.current !== undefined && { base: shown.current }),
            },
          },
        );
        dispatch({ kind, to: result.artifact.version });
        setError(undefined);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : String(failure));
      } finally {
        await client.invalidateQueries({ queryKey: ["artifact", artifactId] });
        setBusy(false);
      }
    },
    [artifactId, client],
  );
  const undo = useCallback(() => void move("undone"), [move]);
  const redo = useCallback(() => void move("redone"), [move]);

  useUndoKeys(busy, undo, redo);

  return {
    canUndo: history.undo.length > 0 && !busy,
    canRedo: history.redo.length > 0 && !busy,
    undo,
    redo,
    edited,
    error,
  };
}
export type DesignHistory = ReturnType<typeof useDesignHistory>;
