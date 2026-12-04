import type { ComputerState } from "@chagent/shared";
import { eq, lt } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { computer, member } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { appendEvent } from "../runs/journal.ts";
import type { ComputerAccess } from "./access.ts";
import type { SpawnerLink } from "./link.ts";

export type ComputerControl = "start" | "stop" | "reset" | "remove";

type Deps = {
  db: Database;
  link: SpawnerLink;
  notify(workspaceId: string): void;
  logger?: Logger | undefined;
  /** Stops a computer unused for this long. */
  idleMs?: number;
};

type Pause = { done: Promise<void>; release(): void };

type Context = Deps & {
  states: Map<string, ComputerState>;
  /** Agents whose computer a human holds: their actions wait. */
  paused: Map<string, Pause>;
};

function pause(): Pause {
  const { promise, resolve } = Promise.withResolvers<void>();
  return { done: promise, release: () => resolve() };
}

function rowOf(db: Database, agentMemberId: string) {
  return db
    .select()
    .from(computer)
    .where(eq(computer.agentMemberId, agentMemberId))
    .get();
}

function ensureRow(db: Database, agentMemberId: string) {
  const found = rowOf(db, agentMemberId);
  if (found) return found;
  const owner = db
    .select({ workspaceId: member.workspaceId })
    .from(member)
    .where(eq(member.id, agentMemberId))
    .get();
  if (!owner) throw new AppError("NOT_FOUND", "agents:errors.agentNotFound");
  const row = {
    id: newId(),
    agentMemberId,
    workspaceId: owner.workspaceId,
    lastUsedAt: new Date(),
    createdAt: new Date(),
  };
  db.insert(computer).values(row).run();
  return row;
}

function setState(
  context: Context,
  computerId: string,
  state: ComputerState,
): void {
  const { db, states } = context;
  if (states.get(computerId) === state) return;
  states.set(computerId, state);
  const row = db
    .select({ workspaceId: computer.workspaceId, agentId: member.agentId })
    .from(computer)
    .innerJoin(member, eq(member.id, computer.agentMemberId))
    .where(eq(computer.id, computerId))
    .get();
  if (!row?.agentId) return;
  appendEvent(db, row.workspaceId, "computer.updated", {
    agentId: row.agentId,
    state,
  });
  context.notify(row.workspaceId);
}

/** The computer of an agent, started if needed, marked as just used. */
async function ready(context: Context, agentMemberId: string) {
  const { db, link, states } = context;
  await context.paused.get(agentMemberId)?.done;
  const row = ensureRow(db, agentMemberId);
  db.update(computer)
    .set({ lastUsedAt: new Date() })
    .where(eq(computer.id, row.id))
    .run();
  if (states.get(row.id) !== "running") {
    const started = await link.request({
      type: "computer.start",
      computerId: row.id,
    });
    setState(context, row.id, started.state);
  }
  return row.id;
}

async function control(
  context: Context,
  agentMemberId: string,
  action: ComputerControl,
): Promise<void> {
  const { db, link } = context;
  if (action === "start") {
    await ready(context, agentMemberId);
    return;
  }
  const row = rowOf(db, agentMemberId);
  if (!row) return;
  const computerId = row.id;
  const result =
    action === "stop"
      ? await link.request({ type: "computer.stop", computerId })
      : await link.request({
          type: "computer.remove",
          computerId,
          keepFiles: false,
        });
  setState(context, computerId, result.state);
  if (action === "remove") {
    db.delete(computer).where(eq(computer.id, computerId)).run();
  }
}

/** Stops the running computers nobody used for a while. */
async function sweep(context: Context, now: number): Promise<void> {
  const since = new Date(now - (context.idleMs ?? 15 * 60_000));
  const idle = context.db
    .select()
    .from(computer)
    .where(lt(computer.lastUsedAt, since))
    .all()
    .filter((row) => context.states.get(row.id) === "running");
  for (const row of idle) {
    try {
      await control(context, row.agentMemberId, "stop");
    } catch (error) {
      context.logger?.warn(
        { err: error, computerId: row.id },
        "Stopping the computer failed",
      );
    }
  }
}

/** The agents' computers: rows here, containers through the spawner. */
export function createComputers(deps: Deps) {
  const context: Context = { ...deps, states: new Map(), paused: new Map() };
  const { link } = deps;
  const access: ComputerAccess = {
    exec: async (agentId, input) => {
      const computerId = await ready(context, agentId);
      return link.request({ type: "exec", computerId, ...input });
    },
    readFile: async (agentId, input) => {
      const computerId = await ready(context, agentId);
      return link.request({ type: "file.read", computerId, ...input });
    },
    writeFile: async (agentId, input) => {
      const computerId = await ready(context, agentId);
      return link.request({ type: "file.write", computerId, ...input });
    },
  };
  return {
    access,
    control: (agentMemberId: string, action: ComputerControl) =>
      control(context, agentMemberId, action),
    sweep: (now = Date.now()) => sweep(context, now),
    /** What the spawner reports when it (re)connects. */
    onStates(list: { computerId: string; state: ComputerState }[]): void {
      for (const entry of list)
        setState(context, entry.computerId, entry.state);
    },
    /** A human takes the computer over, or gives it back. */
    takeOver(agentMemberId: string, active: boolean): void {
      const current = context.paused.get(agentMemberId);
      if (active && !current) context.paused.set(agentMemberId, pause());
      if (!active && current) {
        context.paused.delete(agentMemberId);
        current.release();
      }
    },
    takenOver: (agentMemberId: string) => context.paused.has(agentMemberId),
    /** The container's id, once the computer runs. */
    computerOf: (agentMemberId: string) => ready(context, agentMemberId),
    stateOf(agentMemberId: string): ComputerState {
      const row = rowOf(deps.db, agentMemberId);
      return row ? (context.states.get(row.id) ?? "absent") : "absent";
    },
  };
}

export type Computers = ReturnType<typeof createComputers>;
