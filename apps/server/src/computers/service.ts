import type { ComputerState } from "@chagent/shared";
import { and, asc, eq, lt } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { computer, member, run } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { appendEvent } from "../runs/journal.ts";
import type { ComputerAccess } from "./access.ts";
import { createLeases, type Leases } from "./leases.ts";
import type { SpawnerLink } from "./link.ts";

export type ComputerControl = "start" | "stop" | "reset";

type Deps = {
  db: Database;
  link: SpawnerLink;
  notify(workspaceId: string): void;
  logger?: Logger | undefined;
  /** Stops a computer unused for this long. */
  idleMs?: number;
  /** An agent done with its actions keeps its computer this long. */
  graceMs?: number;
};

type Pause = { done: Promise<void>; release(): void };

type Context = Deps & {
  states: Map<string, ComputerState>;
  /** Computers a human holds: the actions on them wait. */
  paused: Map<string, Pause>;
  leases: Leases;
  /** agent → actions in progress on its computer. */
  inFlight: Map<string, number>;
  /** agent → when it last acted on a computer. */
  lastAction: Map<string, number>;
};

function pause(): Pause {
  const { promise, resolve } = Promise.withResolvers<void>();
  return { done: promise, release: () => resolve() };
}

function computerIds(db: Database, workspaceId: string): string[] {
  return db
    .select({ id: computer.id })
    .from(computer)
    .where(eq(computer.workspaceId, workspaceId))
    .orderBy(asc(computer.createdAt), asc(computer.id))
    .all()
    .map((row) => row.id);
}

function workspaceOf(db: Database, agentMemberId: string): string {
  const owner = db
    .select({ workspaceId: member.workspaceId })
    .from(member)
    .where(eq(member.id, agentMemberId))
    .get();
  if (!owner) throw new AppError("NOT_FOUND", "agents:errors.agentNotFound");
  return owner.workspaceId;
}

/** Adds a computer to the workspace. */
export function addComputer(
  db: Database,
  workspaceId: string,
  name: string | null = null,
): string {
  const id = newId();
  const now = new Date();
  db.insert(computer)
    .values({ id, workspaceId, name, lastUsedAt: now, createdAt: now })
    .run();
  return id;
}

function changed(context: Context, workspaceId: string): void {
  appendEvent(context.db, workspaceId, "computer.updated", {});
  context.notify(workspaceId);
}

function setState(
  context: Context,
  computerId: string,
  state: ComputerState,
): void {
  if (context.states.get(computerId) === state) return;
  context.states.set(computerId, state);
  const row = context.db
    .select({ workspaceId: computer.workspaceId })
    .from(computer)
    .where(eq(computer.id, computerId))
    .get();
  if (row) changed(context, row.workspaceId);
}

/** Its computer for an action: taken in turn, started if needed. */
async function ready(context: Context, agentMemberId: string) {
  const { db, link, states, leases } = context;
  const workspaceId = workspaceOf(db, agentMemberId);
  // The first agent to need one gets the workspace's first computer.
  if (computerIds(db, workspaceId).length === 0) {
    addComputer(db, workspaceId);
  }
  const computerId = await leases.acquire(workspaceId, agentMemberId);
  context.lastAction.set(agentMemberId, Date.now());
  await context.paused.get(computerId)?.done;
  db.update(computer)
    .set({ lastUsedAt: new Date() })
    .where(eq(computer.id, computerId))
    .run();
  if (states.get(computerId) !== "running") {
    const started = await link.request({ type: "computer.start", computerId });
    setState(context, computerId, started.state);
  }
  return computerId;
}

/** Counts the action while it runs: its computer stays the agent's. */
async function acting<T>(
  context: Context,
  agentMemberId: string,
  action: (computerId: string) => Promise<T>,
): Promise<T> {
  const { inFlight } = context;
  inFlight.set(agentMemberId, (inFlight.get(agentMemberId) ?? 0) + 1);
  try {
    return await action(await ready(context, agentMemberId));
  } finally {
    inFlight.set(agentMemberId, (inFlight.get(agentMemberId) ?? 1) - 1);
    context.lastAction.set(agentMemberId, Date.now());
  }
}

function running(db: Database, agentMemberId: string): boolean {
  const found = db
    .select({ id: run.id })
    .from(run)
    .where(and(eq(run.agentMemberId, agentMemberId), eq(run.status, "running")))
    .limit(1)
    .get();
  return found !== undefined;
}

/** Frees the agent's computer once it has no run going and no action left. */
function releaseIfIdle(context: Context, agentMemberId: string): void {
  if (running(context.db, agentMemberId)) return;
  if ((context.inFlight.get(agentMemberId) ?? 0) > 0) return;
  context.leases.release(agentMemberId);
}

async function control(
  context: Context,
  computerId: string,
  action: ComputerControl,
): Promise<void> {
  const { link } = context;
  const result =
    action === "start"
      ? await link.request({ type: "computer.start", computerId })
      : action === "stop"
        ? await link.request({ type: "computer.stop", computerId })
        : await link.request({
            type: "computer.remove",
            computerId,
            keepFiles: false,
          });
  setState(context, computerId, result.state);
}

/** Stops idle computers; frees those their agent no longer needs. */
async function sweep(context: Context, now: number): Promise<void> {
  const grace = context.graceMs ?? 10_000;
  for (const held of context.leases.holders()) {
    const last = context.lastAction.get(held.agentMemberId) ?? 0;
    if (now - last >= grace) releaseIfIdle(context, held.agentMemberId);
  }
  const since = new Date(now - (context.idleMs ?? 15 * 60_000));
  const idle = context.db
    .select()
    .from(computer)
    .where(lt(computer.lastUsedAt, since))
    .all()
    .filter(
      (row) =>
        context.states.get(row.id) === "running" &&
        context.leases.holderOf(row.workspaceId, row.id) === undefined,
    );
  for (const row of idle) {
    try {
      await control(context, row.id, "stop");
    } catch (error) {
      context.logger?.warn(
        { err: error, computerId: row.id },
        "Stopping the computer failed",
      );
    }
  }
}

async function remove(
  context: Context,
  workspaceId: string,
  computerId: string,
): Promise<void> {
  if (context.leases.holderOf(workspaceId, computerId) !== undefined) {
    throw new AppError("COMPUTER_IN_USE", "computers:errors.inUse");
  }
  await control(context, computerId, "reset");
  context.db.delete(computer).where(eq(computer.id, computerId)).run();
  context.states.delete(computerId);
  context.leases.refresh(workspaceId);
}

function takeOver(context: Context, computerId: string, active: boolean) {
  const current = context.paused.get(computerId);
  if (active && !current) context.paused.set(computerId, pause());
  if (!active && current) {
    context.paused.delete(computerId);
    current.release();
  }
  const row = context.db
    .select({ workspaceId: computer.workspaceId })
    .from(computer)
    .where(eq(computer.id, computerId))
    .get();
  if (row) changed(context, row.workspaceId);
}

/** The workspace's computers: rows here, containers through the spawner. */
export function createComputers(deps: Deps) {
  const context: Context = {
    ...deps,
    states: new Map(),
    paused: new Map(),
    inFlight: new Map(),
    lastAction: new Map(),
    leases: createLeases({
      computersOf: (workspaceId) => computerIds(deps.db, workspaceId),
      onChange: (workspaceId) => changed(context, workspaceId),
    }),
  };
  const { link } = deps;
  const access: ComputerAccess = {
    exec: (agentId, input) =>
      acting(context, agentId, (computerId) =>
        link.request({ type: "exec", computerId, ...input }),
      ),
    readFile: (agentId, input) =>
      acting(context, agentId, (computerId) =>
        link.request({ type: "file.read", computerId, ...input }),
      ),
    writeFile: (agentId, input) =>
      acting(context, agentId, (computerId) =>
        link.request({ type: "file.write", computerId, ...input }),
      ),
  };
  return {
    access,
    leases: context.leases,
    control: (computerId: string, action: ComputerControl) =>
      control(context, computerId, action),
    /** Deletes a computer that nobody uses, files included. */
    remove: (workspaceId: string, computerId: string) =>
      remove(context, workspaceId, computerId),
    /** A computer was added: those waiting may take it. */
    added: (workspaceId: string) => context.leases.refresh(workspaceId),
    sweep: (now = Date.now()) => sweep(context, now),
    /** An agent's turn ended: its computer goes to the next in line. */
    turnEnded(agentMemberId: string): void {
      if (running(deps.db, agentMemberId)) return;
      context.leases.leave(
        agentMemberId,
        new AppError("COMPUTER_WAIT_ENDED", "computers:errors.waitEnded"),
      );
      releaseIfIdle(context, agentMemberId);
    },
    /** What the spawner reports when it (re)connects. */
    onStates(list: { computerId: string; state: ComputerState }[]): void {
      for (const entry of list)
        setState(context, entry.computerId, entry.state);
    },
    /** A human takes a computer over, or gives it back. */
    takeOver: (computerId: string, active: boolean) =>
      takeOver(context, computerId, active),
    takenOver: (computerId: string) => context.paused.has(computerId),
    /** The agent's computer, waiting its turn if needed (MCP processes). */
    computerOf: (agentMemberId: string) => ready(context, agentMemberId),
    stateOf: (computerId: string): ComputerState =>
      context.states.get(computerId) ?? "absent",
  };
}

export type Computers = ReturnType<typeof createComputers>;
