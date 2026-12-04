/**
 * Wakes the readers of a workspace's event journal. Events themselves stay in
 * the database: a missed signal only delays a reader, it never loses anything.
 */
export function createSignals() {
  const waiting = new Map<string, Set<() => void>>();

  return {
    notify(workspaceId: string): void {
      for (const wake of waiting.get(workspaceId) ?? []) wake();
    },
    /** Resolves to true when notified, false after `ms` or on abort. */
    wait(workspaceId: string, ms: number, signal: AbortSignal) {
      return new Promise<boolean>((resolve) => {
        if (signal.aborted) return resolve(false);
        const readers = waiting.get(workspaceId) ?? new Set();
        waiting.set(workspaceId, readers);
        const finish = (notified: boolean) => {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          readers.delete(wake);
          if (readers.size === 0) waiting.delete(workspaceId);
          resolve(notified);
        };
        const wake = () => finish(true);
        const abort = () => finish(false);
        const timer = setTimeout(() => finish(false), ms);
        signal.addEventListener("abort", abort, { once: true });
        readers.add(wake);
      });
    },
  };
}

export type Signals = ReturnType<typeof createSignals>;
