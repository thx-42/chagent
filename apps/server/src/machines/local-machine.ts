import { and, eq, inArray, ne } from "drizzle-orm";
import type { Logger } from "pino";
import type { SpawnerLink } from "../computers/link.ts";
import type { Database } from "../db/database.ts";
import { machine } from "../db/schema.ts";
import type { MachineLinks } from "./machine-links.ts";

/** The id of "Ce serveur", the machine this process runs on. */
export const localMachineId = "local";

const refreshEveryMs = 15_000;

/** "Ce serveur": created once, its id is "local". */
export function ensureLocalMachine(db: Database, name: string): void {
  const now = new Date();
  db.insert(machine)
    .values({
      id: localMachineId,
      name,
      kind: "local",
      state: "offline",
      updatedAt: now,
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
}

/** Offline, unless asleep: an asleep server has no spawner to answer (D-149). */
function markOffline(db: Database, machineId: string): void {
  db.update(machine)
    .set({ state: "offline", updatedAt: new Date() })
    .where(and(eq(machine.id, machineId), ne(machine.state, "asleep")))
    .run();
}

/** Asks a machine's spawner what it has and stores it; offline when it cannot answer. */
export async function refreshMachine(
  db: Database,
  link: Pick<SpawnerLink, "request" | "connected">,
  machineId: string,
  logger?: Logger,
): Promise<void> {
  if (!link.connected()) {
    markOffline(db, machineId);
    return;
  }
  try {
    const [description, usage] = await Promise.all([
      link.request({ type: "machine.describe" }),
      link.request({ type: "machine.usage" }),
    ]);
    db.update(machine)
      .set({ state: "online", description, usage, updatedAt: new Date() })
      .where(eq(machine.id, machineId))
      .run();
  } catch (error) {
    markOffline(db, machineId);
    logger?.warn(
      { err: error, machineId },
      "Machine refresh failed: it is offline",
    );
  }
}

/** Asks the spawner what the machine is and what is taken, and stores it; offline when it cannot answer. */
export async function refreshLocalMachine(
  db: Database,
  link: Pick<SpawnerLink, "request" | "connected">,
): Promise<void> {
  await refreshMachine(db, link, localMachineId);
}

/** Refreshes every 15 s while the server runs; the timer does not keep the process alive. */
export function watchLocalMachine(
  db: Database,
  link: Pick<SpawnerLink, "request" | "connected">,
  logger: Logger,
): () => void {
  const tick = () => {
    void refreshMachine(db, link, localMachineId, logger);
  };
  tick();
  const timer = setInterval(tick, refreshEveryMs);
  timer.unref();
  return () => clearInterval(timer);
}

/** Every SSH machine's or paired computer's spawner says what it has; a missing link means offline. */
export function watchRemoteMachines(
  db: Database,
  links: Pick<MachineLinks, "of">,
  logger: Logger,
): () => void {
  const tick = () => {
    const remotes = db
      .select({ id: machine.id })
      .from(machine)
      .where(inArray(machine.kind, ["ssh", "device"]))
      .all();
    for (const remote of remotes) {
      void refreshMachine(db, links.of(remote.id), remote.id, logger);
    }
  };
  tick();
  const timer = setInterval(tick, refreshEveryMs);
  timer.unref();
  return () => clearInterval(timer);
}
