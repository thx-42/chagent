import { useSyncExternalStore } from "react";

/** Whether the code space's column of projects is folded away (⌘B). */
const key = "felis-code-inbox";
const listeners = new Set<() => void>();
let folded = localStorage.getItem(key) === "folded";

export function toggleInbox(): void {
  folded = !folded;
  localStorage.setItem(key, folded ? "folded" : "open");
  for (const listener of listeners) listener();
}

export function useInboxFolded(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => folded,
  );
}
