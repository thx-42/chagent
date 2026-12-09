import { type RefObject, useCallback, useRef } from "react";
import { i18n } from "../i18n/i18n.ts";
import { tellBoard } from "./design-bridge.ts";
import { pngBytes, type Scale } from "./png-export.ts";

/** A board that has not answered by then never will. */
const patience = 30_000;

type Waiting = Map<number, (png: string | null) => void>;

/**
 * Boards drawn as PNG by their own editor's script (D-135): the frame is
 * an opaque origin, so only the page itself can read its pixels.
 */
export function useBoardPng(frames: RefObject<Map<string, Window>>) {
  const waiting = useRef<Waiting>(new Map());
  const last = useRef(0);
  const png = useCallback(
    (board: string, scale: Scale) =>
      new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
        const failed = () =>
          new Error(i18n.t("artifacts:design.png.failed", { board }));
        const frame = frames.current.get(board);
        if (!frame) {
          reject(failed());
          return;
        }
        last.current += 1;
        const request = last.current;
        const timer = setTimeout(() => answer(null), patience);
        const answer = (data: string | null) => {
          clearTimeout(timer);
          waiting.current.delete(request);
          const bytes = data === null ? undefined : pngBytes(data);
          if (bytes) resolve(bytes);
          else reject(failed());
        };
        waiting.current.set(request, answer);
        tellBoard(frame, { kind: "png", request, scale });
      }),
    [frames],
  );
  const settle = useCallback((request: number, data: string | null) => {
    waiting.current.get(request)?.(data);
  }, []);
  return { png, settle };
}
