import { z } from "zod";

/** Where a computer stands, as Docker sees it. */
export const computerStateSchema = z.enum([
  "absent",
  "stopped",
  "running",
  "error",
]);

const computerId = z.string().min(1).max(64);
const projectId = z.string().min(1).max(64);
const requestId = z.string().min(1).max(64);

/** A file path inside the computer; relative paths start at the home folder. */
const computerPath = z.string().min(1).max(4096);

/** A file path inside a project's environment; relative paths start at /workspace. */
const workspacePath = z.string().min(1).max(4096);

function requestOf<T extends string, S extends z.ZodRawShape>(
  type: T,
  shape: S,
) {
  return z.strictObject({ id: requestId, type: z.literal(type), ...shape });
}

/** What the server asks the spawner, the only process that talks to Docker. */
export const spawnerRequestSchema = z.discriminatedUnion("type", [
  /** What this machine has: OS, architecture, resources, Docker and gVisor. */
  requestOf("machine.describe", {}),
  /** What this machine uses now, sampled every 15 s. */
  requestOf("machine.usage", {}),
  /** Creates the computer if needed and starts it. */
  requestOf("computer.start", { computerId }),
  requestOf("computer.stop", { computerId }),
  /** Deletes the container; its files too unless `keepFiles`. */
  requestOf("computer.remove", { computerId, keepFiles: z.boolean() }),
  requestOf("computer.inspect", { computerId }),
  /** Creates the project's environment if needed and starts it. */
  requestOf("project.start", {
    projectId,
    image: z.string().min(1).max(200),
    cpus: z.number().min(0.5).max(64),
    memoryBytes: z.number().int().min(268_435_456),
    pids: z.number().int().min(64).max(65_536).default(4096),
    gvisor: z.boolean(),
  }),
  requestOf("project.stop", { projectId }),
  requestOf("project.inspect", { projectId }),
  /** Deletes the container; its volumes and network too unless `keepFiles`. */
  requestOf("project.remove", { projectId, keepFiles: z.boolean() }),
  /** Runs a command in the project's environment, as `dev`, from /workspace. */
  requestOf("project.exec", {
    projectId,
    command: z.string().min(1).max(20_000),
    cwd: workspacePath.optional(),
    timeoutMs: z.number().int().min(1000).max(600_000),
  }),
  requestOf("project.file.read", {
    projectId,
    path: workspacePath,
    maxBytes: z.number().int().min(1).max(1_000_000),
  }),
  requestOf("project.file.write", {
    projectId,
    path: workspacePath,
    content: z.string().max(1_000_000),
  }),
  /**
   * Opens an interactive terminal as `dev` in the project's environment; the
   * spawner joins it to the server's process relay for this session.
   */
  requestOf("project.terminal.open", {
    projectId,
    sessionId: z.string().min(1),
    cols: z.number().int().min(10).max(500),
    rows: z.number().int().min(5).max(200),
  }),
  /** Changes the size of an open terminal. */
  requestOf("project.terminal.resize", {
    projectId,
    sessionId: z.string().min(1),
    cols: z.number().int().min(10).max(500),
    rows: z.number().int().min(5).max(200),
  }),
  requestOf("exec", {
    computerId,
    command: z.string().min(1).max(20_000),
    cwd: computerPath.optional(),
    timeoutMs: z.number().int().min(1000).max(600_000),
  }),
  requestOf("file.read", {
    computerId,
    path: computerPath,
    maxBytes: z.number().int().min(1).max(1_000_000),
  }),
  requestOf("file.write", {
    computerId,
    path: computerPath,
    content: z.string().max(1_000_000),
  }),
  /** The spawner opens a socket to the server's screen relay for this session. */
  requestOf("screen.open", { computerId, sessionId: z.string().min(1) }),
  /**
   * Starts a process as the `mcp` user; the spawner opens a socket to the server
   * for its standard input and output.
   */
  requestOf("process.open", {
    computerId,
    sessionId: z.string().min(1),
    command: z.array(z.string().min(1).max(2000)).min(1).max(64),
    env: z
      .record(
        z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/),
        z.string().max(8000),
      )
      .default({}),
  }),
]);

const stateResult = z.object({ state: computerStateSchema });

const execResult = z.object({
  exitCode: z.number().int(),
  stdout: z.string(),
  stderr: z.string(),
  /** Output past the limit was dropped. */
  truncated: z.boolean(),
  timedOut: z.boolean(),
  durationMs: z.number().int().nonnegative(),
});

const fileReadResult = z.object({
  content: z.string(),
  truncated: z.boolean(),
});
const fileWriteResult = z.object({ bytes: z.number().int().nonnegative() });

/** The result each request type answers with. */
export const spawnerResultSchemas = {
  "machine.describe": z.object({
    os: z.string(),
    arch: z.string(),
    cpus: z.number().int().positive(),
    memoryBytes: z.number().int().nonnegative(),
    diskBytes: z.number().int().nonnegative(),
    dockerVersion: z.string(),
    /** The `runsc` runtime is declared by Docker. */
    gvisor: z.boolean(),
  }),
  "machine.usage": z.object({
    cpuPercent: z.number().min(0).max(100),
    memoryUsedBytes: z.number().int().nonnegative(),
    diskUsedBytes: z.number().int().nonnegative(),
  }),
  "computer.start": stateResult,
  "computer.stop": stateResult,
  "computer.remove": stateResult,
  "computer.inspect": stateResult.extend({
    memoryBytes: z.number().int().nonnegative().optional(),
  }),
  "project.start": stateResult,
  "project.stop": stateResult,
  "project.remove": stateResult,
  "project.inspect": stateResult.extend({
    memoryBytes: z.number().int().nonnegative().optional(),
  }),
  "project.exec": execResult,
  "project.file.read": fileReadResult,
  "project.file.write": fileWriteResult,
  "project.terminal.open": z.object({}),
  "project.terminal.resize": z.object({}),
  exec: execResult,
  "file.read": fileReadResult,
  "file.write": fileWriteResult,
  "screen.open": z.object({}),
  "process.open": z.object({}),
} satisfies Record<SpawnerRequest["type"], z.ZodType>;

export const spawnerErrorCodeSchema = z.enum([
  "BAD_REQUEST",
  "NOT_FOUND",
  "DOCKER_FAILED",
  "TIMEOUT",
]);

/** What the spawner sends: replies to requests, and events of its own. */
export const spawnerMessageSchema = z.union([
  z.strictObject({ id: requestId, ok: z.literal(true), result: z.unknown() }),
  z.strictObject({
    id: requestId,
    ok: z.literal(false),
    error: z.object({
      code: spawnerErrorCodeSchema,
      message: z.string().max(2000),
    }),
  }),
  z.strictObject({
    type: z.literal("hello"),
    version: z.literal(1),
    computers: z.array(z.object({ computerId, state: computerStateSchema })),
  }),
  z.strictObject({
    type: z.literal("computer.state"),
    computerId,
    state: computerStateSchema,
  }),
]);

export type ComputerState = z.infer<typeof computerStateSchema>;
export type SpawnerRequest = z.infer<typeof spawnerRequestSchema>;
export type SpawnerMessage = z.infer<typeof spawnerMessageSchema>;
export type SpawnerErrorCode = z.infer<typeof spawnerErrorCodeSchema>;
export type SpawnerResult<T extends SpawnerRequest["type"]> = z.infer<
  (typeof spawnerResultSchemas)[T]
>;

/** An agent's right to the computers, as its page shows it. */
export const computerStatusSchema = z.object({
  /** False when no spawner is configured on this instance. */
  available: z.boolean(),
  enabled: z.boolean(),
  access: z.enum(["full", "ask"]),
  /** The computer whose screen is the agent's: only one it may use. */
  computerId: z.string().nullable(),
  /** Every computer of its workspace, and whether it may use it. */
  computers: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      number: z.number().int().positive(),
      allowed: z.boolean(),
    }),
  ),
  state: computerStateSchema,
  /** A human holds that computer: the agent's actions wait. */
  takenOver: z.boolean(),
  /** The agent uses it right now. */
  using: z.boolean(),
  /** The agent waits in line for a computer. */
  waiting: z.boolean(),
});

/** Power zone: only a human changes it, from the agent's page. */
export const computerSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  access: z.enum(["full", "ask"]),
});

/** Power zone: whether one agent may use one computer. */
export const computerRightSchema = z.strictObject({ allowed: z.boolean() });

export const computerControlSchema = z.strictObject({
  action: z.enum(["start", "stop", "reset", "take", "give"]),
});

/** One computer of the workspace, shared by its agents. */
export const workspaceComputerSchema = z.object({
  id: z.string(),
  /** Null: the screen names it « Computer <number> ». */
  name: z.string().nullable(),
  number: z.number().int().positive(),
  state: computerStateSchema,
  /** The agent (its agent id) using it now. */
  holderAgentId: z.string().nullable(),
  takenOver: z.boolean(),
  lastUsedAt: z.number(),
  /** The agents (agent ids) a human allowed to use it. */
  agentIds: z.array(z.string()),
});

export const computerListSchema = z.object({
  available: z.boolean(),
  computers: z.array(workspaceComputerSchema),
  /** Agents (agent ids) waiting for a computer, first in line first. */
  waiting: z.array(z.string()),
});

export const computerNameSchema = z.strictObject({
  name: z.string().trim().min(1).max(60).nullable(),
});

export type WorkspaceComputer = z.infer<typeof workspaceComputerSchema>;
export type ComputerList = z.infer<typeof computerListSchema>;
export type ComputerStatus = z.infer<typeof computerStatusSchema>;
export type ComputerSettings = z.infer<typeof computerSettingsSchema>;
export type ComputerControlInput = z.infer<typeof computerControlSchema>;
