import { useSyncExternalStore } from "react";

/** What the column beside a conversation shows, chosen at the top right. */
export type SideView = "sessions" | "agents";

const key = "felis-side-view";
const listeners = new Set<() => void>();
let state: { view: SideView; query: string } = {
  view: localStorage.getItem(key) === "agents" ? "agents" : "sessions",
  query: "",
};

function set(change: Partial<typeof state>): void {
  state = { ...state, ...change };
  localStorage.setItem(key, state.view);
  for (const listener of listeners) listener();
}

export const showSide = (view: SideView) => set({ view });

export const searchSessions = (query: string) =>
  set({ view: "sessions", query });

export function useSideView() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
