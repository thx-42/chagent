import { useRef } from "react";

const sameGestureMs = 500;

/**
 * Runs an action once for a double click or a repeated Enter: a mutation tells
 * it is pending too late to disable the button between the two.
 */
export function useOnce(): (action: () => void) => void {
  const last = useRef(Number.NEGATIVE_INFINITY);
  return (action) => {
    const now = performance.now();
    if (now - last.current < sameGestureMs) return;
    last.current = now;
    action();
  };
}
