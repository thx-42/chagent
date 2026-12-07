import { type CanvasNote, z } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "../lib/api.ts";
import {
  type BoardMessage,
  boardMessageSchema,
  type Picked,
  tellBoard,
} from "./design-bridge.ts";

export type Scope = "all" | "one";
type ElementEdit = {
  id: number;
  style?: Record<string, string>;
  text?: string;
};
export type DesignChange =
  | { board: string; edits: ElementEdit[] }
  | { notes: CanvasNote[] };

const savedSchema = z.object({
  artifact: z.object({ version: z.number().int().positive() }),
});

/** Saves a human's change as the design's next version (D-126). */
export function useSaveDesign(
  artifactId: string,
  version: number | undefined,
  onVersion: (version: number) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: DesignChange) => {
      const saved = await api(
        `/api/artifacts/${encodeURIComponent(artifactId)}/edits`,
        savedSchema,
        { body: { version, ...change } },
      );
      onVersion(saved.artifact.version);
    },
    // Saved or refused for an older version: either way, the latest.
    onSettled: () =>
      client.invalidateQueries({ queryKey: ["artifact", artifactId] }),
  });
}

function pickedOf(
  board: string,
  data: Extract<BoardMessage, { kind: "picked" }>,
): Picked | undefined {
  if (data.id === null) return undefined;
  return {
    board,
    id: data.id,
    tag: data.tag ?? "",
    group: data.group ?? null,
    text: data.text ?? null,
    look: data.look ?? {},
  };
}

/** What the boards say, each message with the board it came from. */
function useBoardMessages(
  frames: RefObject<Map<string, Window>>,
  onMessage: (board: string, data: BoardMessage) => void,
) {
  const latest = useRef(onMessage);
  latest.current = onMessage;
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      const board = [...frames.current].find(
        ([, frame]) => frame === event.source,
      )?.[0];
      const message = boardMessageSchema.safeParse(event.data);
      if (board !== undefined && message.success) {
        latest.current(board, message.data);
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [frames]);
}

/**
 * The editor's state across boards: their frames, what is picked, which
 * elements share its style, a text being rewritten in place.
 */
export function useDesignEditor(save: (change: DesignChange) => void) {
  const frames = useRef(new Map<string, Window>());
  const counts = useRef(new Map<string, Record<string, number>>());
  const [picked, setPicked] = useState<Picked | undefined>(undefined);
  const [scope, setScope] = useState<Scope>("all");
  const [writing, setWriting] = useState<string | undefined>(undefined);
  const [, recount] = useState(0);

  const show = useCallback((shown: Picked | undefined, shownScope: Scope) => {
    for (const [board, frame] of frames.current) {
      tellBoard(frame, {
        kind: "select",
        id: shown?.board === board ? shown.id : null,
        group: shownScope === "all" ? (shown?.group ?? null) : null,
      });
    }
  }, []);
  useEffect(() => show(picked, scope), [show, picked, scope]);

  useBoardMessages(frames, (board, data) => {
    if (data.kind === "styles") {
      counts.current.set(board, data.counts);
      recount((n) => n + 1);
      // A board saved anew reloads: what was picked shows again.
      show(picked, scope);
    } else if (data.kind === "picked") {
      setPicked(pickedOf(board, data));
    } else {
      setWriting(undefined);
      if (data.id !== null && data.text !== undefined) {
        save({ board, edits: [{ id: data.id, text: data.text }] });
      }
    }
  });

  const groupCount = (group: string | null) =>
    group === null
      ? 0
      : [...counts.current.values()].reduce(
          (sum, found) => sum + (found[group] ?? 0),
          0,
        );
  const onFrame = useCallback((board: string, frame: Window | null) => {
    if (frame) frames.current.set(board, frame);
    else frames.current.delete(board);
  }, []);
  const frameOf = (board: string) => frames.current.get(board);
  return {
    picked,
    setPicked,
    scope,
    setScope,
    writing,
    setWriting,
    groupCount,
    onFrame,
    frameOf,
  };
}
export type DesignEditor = ReturnType<typeof useDesignEditor>;
