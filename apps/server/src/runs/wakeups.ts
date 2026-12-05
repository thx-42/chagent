type Waiter = (answer: string | undefined) => void;

/**
 * Turns of a subscription CLI, and delegations, stay open while a human
 * decides or answers: the decision wakes them instead of relaunching the run
 * (D-037). A turn may have several of them waiting at once.
 */
export function createWakeups() {
  const waiting = new Map<string, Set<Waiter>>();

  return {
    /** Resolves with the answer, if any; rejects when the run is aborted. */
    wait(runId: string, signal: AbortSignal): Promise<string | undefined> {
      return new Promise((resolve, reject) => {
        const waiters = waiting.get(runId) ?? new Set<Waiter>();
        const waiter: Waiter = (answer) => {
          signal.removeEventListener("abort", abort);
          resolve(answer);
        };
        const abort = () => {
          waiters.delete(waiter);
          if (waiters.size === 0) waiting.delete(runId);
          reject(signal.reason);
        };
        if (signal.aborted) return reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        waiting.set(runId, waiters.add(waiter));
      });
    },
    has: (runId: string) => waiting.has(runId),
    /** Returns false when no open turn waits on this run. */
    wake(runId: string, answer?: string): boolean {
      const waiters = waiting.get(runId);
      if (!waiters) return false;
      waiting.delete(runId);
      for (const waiter of waiters) waiter(answer);
      return true;
    },
  };
}

export type Wakeups = ReturnType<typeof createWakeups>;
