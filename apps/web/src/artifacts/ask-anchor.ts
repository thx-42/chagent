import { useViewport } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { type Box, onScreen } from "./design-selection.ts";

/** The frame showing a board, found by the window inside it. */
function frameElement(frame: Window | undefined) {
  if (!frame) return undefined;
  return [...document.querySelectorAll("iframe")].find(
    (element) => element.contentWindow === frame,
  );
}

/**
 * Where the picked elements are over the stage: their box, which the
 * board tells in its own pixels, placed where the canvas draws the board,
 * again when the canvas pans or zooms and when the window resizes.
 */
export function useAnchor(
  box: Box | undefined,
  frame: Window | undefined,
  boardWidth: number | undefined,
) {
  const stage = useRef<HTMLDivElement | null>(null);
  // Read for its changes only: each pan or zoom places the box again.
  useViewport();
  const [, bump] = useState(0);
  useEffect(() => {
    const resized = () => bump((n) => n + 1);
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  const host = stage.current?.getBoundingClientRect();
  const element = frameElement(frame);
  if (!box || !host || !element || !boardWidth) {
    return { stage, at: undefined, view: undefined };
  }
  const shown = onScreen(box, element.getBoundingClientRect(), boardWidth);
  return {
    stage,
    at: { ...shown, x: shown.x - host.left, y: shown.y - host.top },
    view: { w: host.width, h: host.height },
  };
}
