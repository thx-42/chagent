/** How long the vault stays open without activity (D-097). */
export const unlockIdleMs = 5 * 60_000;

/**
 * Which sessions have the vault open, kept in memory only: a restart locks
 * every vault. Each use pushes the deadline back.
 */
export function createUnlocks(now: () => number = Date.now) {
  const until = new Map<string, number>();
  function remaining(sessionId: string): number | undefined {
    const deadline = until.get(sessionId);
    if (deadline === undefined) return undefined;
    const left = deadline - now();
    if (left > 0) return left;
    until.delete(sessionId);
    return undefined;
  }
  return {
    open(sessionId: string): void {
      until.set(sessionId, now() + unlockIdleMs);
    },
    close(sessionId: string): void {
      until.delete(sessionId);
    },
    remaining,
    /** True, and the deadline pushed back, when the vault is open. */
    touch(sessionId: string): boolean {
      if (remaining(sessionId) === undefined) return false;
      until.set(sessionId, now() + unlockIdleMs);
      return true;
    },
  };
}

export type Unlocks = ReturnType<typeof createUnlocks>;
