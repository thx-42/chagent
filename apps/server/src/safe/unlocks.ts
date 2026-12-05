/** How long the vault stays open without activity (D-097). */
export const unlockIdleMs = 5 * 60_000;

/**
 * Which sessions have the vault open, kept in memory only: a restart locks
 * every vault. Each use pushes the deadline back.
 */
export function createUnlocks(now: () => number = Date.now) {
  const until = new Map<string, number>();
  /** Sessions whose sign-in already opened the vault once. */
  const claimed = new Set<string>();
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
    /** A sign-in opens the vault once: the next opening asks for another. */
    claim(sessionId: string): boolean {
      if (claimed.has(sessionId)) return false;
      claimed.add(sessionId);
      return true;
    },
    claimed: (sessionId: string) => claimed.has(sessionId),
    /** True, and the deadline pushed back, when the vault is open. */
    touch(sessionId: string): boolean {
      if (remaining(sessionId) === undefined) return false;
      until.set(sessionId, now() + unlockIdleMs);
      return true;
    },
  };
}

export type Unlocks = ReturnType<typeof createUnlocks>;
