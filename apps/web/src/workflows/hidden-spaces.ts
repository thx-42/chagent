import { useSyncExternalStore } from "react";
import { z } from "zod";

const hiddenKey = "chagent.hiddenSpaces";
const listeners = new Set<() => void>();
const hiddenSchema = z.array(z.string()).catch([]);

function read(): string {
  return globalThis.localStorage?.getItem(hiddenKey) ?? "[]";
}

function parse(raw: string): readonly string[] {
  try {
    return hiddenSchema.parse(JSON.parse(raw));
  } catch {
    // A value another version wrote: every space shows again.
    return [];
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  globalThis.addEventListener?.("storage", listener);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.("storage", listener);
  };
}

/** The spaces unpinned from the sidebar, on this device (D-132). */
export function useHiddenSpaces(): readonly string[] {
  return parse(useSyncExternalStore(subscribe, read, () => "[]"));
}

/** Pins a space back, or hides it. */
export function toggleSpace(key: string): void {
  const hidden = parse(read());
  const next = hidden.includes(key)
    ? hidden.filter((one) => one !== key)
    : [...hidden, key];
  globalThis.localStorage?.setItem(hiddenKey, JSON.stringify(next));
  for (const listener of listeners) listener();
}
