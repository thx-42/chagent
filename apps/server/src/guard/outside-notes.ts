/**
 * Outside texts a run's instructions carry, such as a project's README (D-141):
 * they reach the agent without a call, so the guard learns them from here.
 * Kept in memory for the last runs only; a restarted server reads them again.
 */
const notes = new Map<string, string[]>();
const keptRuns = 200;

/** Remembers the outside texts given to this run, replacing earlier ones. */
export function noteOutside(runId: string, texts: string[]): void {
  notes.delete(runId);
  if (texts.length === 0) return;
  notes.set(runId, texts);
  // A Map keeps insertion order: the oldest run is first.
  while (notes.size > keptRuns) {
    const oldest = notes.keys().next().value;
    if (oldest === undefined) break;
    notes.delete(oldest);
  }
}

/** The outside texts this run's instructions carried. */
export function outsideNotes(runId: string): string[] {
  return notes.get(runId) ?? [];
}
