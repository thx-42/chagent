/** How to kill each command at work, by the id of the request that started it. */
const running = new Map<string, () => void>();

/** Registers a command; returns what forgets it once it has ended. */
export function trackCommand(id: string, kill: () => void): () => void {
  running.set(id, kill);
  return () => {
    running.delete(id);
  };
}

/** A command already over is left alone: there is nothing to stop. */
export function cancelCommand(id: string): void {
  running.get(id)?.();
}
