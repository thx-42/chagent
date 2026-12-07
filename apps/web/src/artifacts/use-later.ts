import { useCallback, useRef } from "react";

/**
 * Runs an action after a pause, one per key: a new call for the same key
 * replaces the one waiting, so a dragged slider sends its last value only.
 */
export function useLater(delay = 300) {
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  return useCallback(
    (key: string, action: () => void) => {
      const waiting = timers.current.get(key);
      if (waiting !== undefined) clearTimeout(waiting);
      timers.current.set(
        key,
        setTimeout(() => {
          timers.current.delete(key);
          action();
        }, delay),
      );
    },
    [delay],
  );
}
