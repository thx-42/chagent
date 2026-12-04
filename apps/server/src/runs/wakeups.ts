/**
 * Turns of a subscription CLI stay open while a human decides or answers:
 * the decision wakes them instead of relaunching the run (D-037).
 */
export function createWakeups() {
  const waiting = new Map<string, (answer: string | undefined) => void>();

  return {
    /** Resolves with the answer, if any; rejects when the run is aborted. */
    wait(runId: string, signal: AbortSignal): Promise<string | undefined> {
      return new Promise((resolve, reject) => {
        const abort = () => {
          waiting.delete(runId);
          reject(signal.reason);
        };
        if (signal.aborted) return abort();
        signal.addEventListener("abort", abort, { once: true });
        waiting.set(runId, (answer) => {
          signal.removeEventListener("abort", abort);
          resolve(answer);
        });
      });
    },
    has: (runId: string) => waiting.has(runId),
    /** Returns false when no open turn waits on this run. */
    wake(runId: string, answer?: string): boolean {
      const resolve = waiting.get(runId);
      if (!resolve) return false;
      waiting.delete(runId);
      resolve(answer);
      return true;
    },
  };
}

export type Wakeups = ReturnType<typeof createWakeups>;
