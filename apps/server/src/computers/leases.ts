/**
 * Who uses which computer of a workspace, and who waits for one.
 *
 * An agent holds at most one computer. When every computer is taken, it
 * waits in the workspace's line; the first in line takes the next computer
 * that frees up. An agent gets back the computer it used last when that one
 * is free, so its files are where it left them.
 */

type Waiter = {
  agentMemberId: string;
  grant(computerId: string): void;
  fail(reason: Error): void;
};

type Workspace = {
  /** computerId → agent holding it. */
  holders: Map<string, string>;
  line: Waiter[];
};

export type LeasesDeps = {
  /** The workspace's computers, oldest first. */
  computersOf(workspaceId: string): string[];
  /** Someone took, freed or started waiting for a computer. */
  onChange(workspaceId: string): void;
};

type State = {
  deps: LeasesDeps;
  workspaces: Map<string, Workspace>;
  /** agent → workspace and computer held. */
  held: Map<string, { workspaceId: string; computerId: string }>;
  /** agent → the computer it used last. */
  last: Map<string, string>;
  /** agent → its wait in progress. */
  pending: Map<string, Promise<string>>;
};

function workspaceOf(state: State, workspaceId: string): Workspace {
  let found = state.workspaces.get(workspaceId);
  if (!found) {
    found = { holders: new Map(), line: [] };
    state.workspaces.set(workspaceId, found);
  }
  return found;
}

function free(
  state: State,
  workspaceId: string,
  preferred?: string,
): string | undefined {
  const { holders } = workspaceOf(state, workspaceId);
  const all = state.deps
    .computersOf(workspaceId)
    .filter((id) => !holders.has(id));
  if (preferred !== undefined && all.includes(preferred)) return preferred;
  return all[0];
}

function give(
  state: State,
  workspaceId: string,
  computerId: string,
  agent: string,
): void {
  workspaceOf(state, workspaceId).holders.set(computerId, agent);
  state.held.set(agent, { workspaceId, computerId });
  state.last.set(agent, computerId);
}

/** Hands free computers to those waiting, in order. */
function serve(state: State, workspaceId: string): void {
  const { line } = workspaceOf(state, workspaceId);
  for (let first = line[0]; first; first = line[0]) {
    const computerId = free(
      state,
      workspaceId,
      state.last.get(first.agentMemberId),
    );
    if (computerId === undefined) return;
    line.shift();
    give(state, workspaceId, computerId, first.agentMemberId);
    first.grant(computerId);
  }
}

function acquire(
  state: State,
  workspaceId: string,
  agentMemberId: string,
): Promise<string> {
  const current = state.held.get(agentMemberId);
  if (current) return Promise.resolve(current.computerId);
  const waiting = state.pending.get(agentMemberId);
  if (waiting) return waiting;
  const { line } = workspaceOf(state, workspaceId);
  const computerId = free(state, workspaceId, state.last.get(agentMemberId));
  if (computerId !== undefined && line.length === 0) {
    give(state, workspaceId, computerId, agentMemberId);
    state.deps.onChange(workspaceId);
    return Promise.resolve(computerId);
  }
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  line.push({ agentMemberId, grant: resolve, fail: reject });
  state.pending.set(agentMemberId, promise);
  const done = () => state.pending.delete(agentMemberId);
  promise.then(done, done);
  serve(state, workspaceId);
  state.deps.onChange(workspaceId);
  return promise;
}

/** Takes the agent out of the line: its wait fails with `reason`. */
function leave(state: State, agentMemberId: string, reason: Error): void {
  for (const [workspaceId, entry] of state.workspaces) {
    const index = entry.line.findIndex(
      (waiter) => waiter.agentMemberId === agentMemberId,
    );
    if (index === -1) continue;
    const [waiter] = entry.line.splice(index, 1);
    waiter?.fail(reason);
    state.deps.onChange(workspaceId);
  }
}

function release(state: State, agentMemberId: string): void {
  const current = state.held.get(agentMemberId);
  if (!current) return;
  state.held.delete(agentMemberId);
  workspaceOf(state, current.workspaceId).holders.delete(current.computerId);
  serve(state, current.workspaceId);
  state.deps.onChange(current.workspaceId);
}

/** Computers were added or removed: forget the gone ones, serve the line. */
function refresh(state: State, workspaceId: string): void {
  const { holders } = workspaceOf(state, workspaceId);
  const known = new Set(state.deps.computersOf(workspaceId));
  for (const [computerId, agent] of holders) {
    if (known.has(computerId)) continue;
    holders.delete(computerId);
    state.held.delete(agent);
  }
  serve(state, workspaceId);
  state.deps.onChange(workspaceId);
}

export function createLeases(deps: LeasesDeps) {
  const state: State = {
    deps,
    workspaces: new Map(),
    held: new Map(),
    last: new Map(),
    pending: new Map(),
  };
  return {
    /** The agent's computer: at once when one is free, else after its turn. */
    acquire: (workspaceId: string, agentMemberId: string) =>
      acquire(state, workspaceId, agentMemberId),
    /** The agent is done for now: its computer goes to the next in line. */
    release: (agentMemberId: string) => release(state, agentMemberId),
    leave: (agentMemberId: string, reason: Error) =>
      leave(state, agentMemberId, reason),
    refresh: (workspaceId: string) => refresh(state, workspaceId),
    waiting: (agentMemberId: string) => state.pending.has(agentMemberId),
    holderOf: (workspaceId: string, computerId: string) =>
      workspaceOf(state, workspaceId).holders.get(computerId),
    heldBy: (agentMemberId: string) =>
      state.held.get(agentMemberId)?.computerId,
    lastOf: (agentMemberId: string) => state.last.get(agentMemberId),
    /** Agents waiting for a computer, first in line first. */
    lineOf: (workspaceId: string) =>
      workspaceOf(state, workspaceId).line.map((entry) => entry.agentMemberId),
    holders: () =>
      [...state.held.entries()].map(([agentMemberId, entry]) => ({
        agentMemberId,
        ...entry,
      })),
  };
}

export type Leases = ReturnType<typeof createLeases>;
