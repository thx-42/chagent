import { useSyncExternalStore } from "react";

const key = "felis-agents-column";
const listeners = new Set<() => void>();
let state: {
  /** The agents show beside the conversation. */
  agents: boolean;
  /** The sessions' window, and what it starts searching for. */
  finder: { query: string } | undefined;
} = { agents: localStorage.getItem(key) === "shown", finder: undefined };

function set(change: Partial<typeof state>): void {
  state = { ...state, ...change };
  localStorage.setItem(key, state.agents ? "shown" : "hidden");
  for (const listener of listeners) listener();
}

export const toggleAgents = () => set({ agents: !state.agents });
export const openFinder = (query = "") => set({ finder: { query } });
export const closeFinder = () => set({ finder: undefined });

export function useSideView() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
