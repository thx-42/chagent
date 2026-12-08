import type { Database } from "../db/database.ts";

/** What a project's browser reserves while it runs (D-138, D-142). */
export const BROWSER_MEMORY_BYTES = 1024 ** 3;

/**
 * The projects whose browser runs, per machine. Kept in memory: a restart
 * forgets them, and the browser goes when its project stops.
 */
const running = new WeakMap<Database, Map<string, string>>();

function browsersOf(db: Database): Map<string, string> {
  let map = running.get(db);
  if (!map) {
    map = new Map();
    running.set(db, map);
  }
  return map;
}

export function browserRuns(db: Database, projectId: string): boolean {
  return browsersOf(db).has(projectId);
}

export function markBrowser(
  db: Database,
  projectId: string,
  machineId: string,
): void {
  browsersOf(db).set(projectId, machineId);
}

export function forgetBrowser(db: Database, projectId: string): void {
  browsersOf(db).delete(projectId);
}

/** The projects whose browser runs, on every machine. */
export function projectsWithBrowser(db: Database): Set<string> {
  return new Set(browsersOf(db).keys());
}

/** The memory the running browsers take on a machine. */
export function browserMemoryOn(db: Database, machineId: string): number {
  let count = 0;
  for (const machine of browsersOf(db).values()) {
    if (machine === machineId) count += 1;
  }
  return count * BROWSER_MEMORY_BYTES;
}
