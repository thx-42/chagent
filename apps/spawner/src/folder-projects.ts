import type { ChildProcess } from "node:child_process";
import {
  type FileHandle,
  mkdir,
  open,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import type { SpawnerResult } from "@chagent/shared";
import { z } from "zod";
import { DriverError } from "./docker-runtime.ts";
import { type ExecInput, killGroup, runCommand } from "./folder-exec.ts";
import { hostPath, projectFolder } from "./folder-paths.ts";
import type { ProjectStart } from "./project-driver.ts";
import { assertProjectId } from "./project-names.ts";

const STATE_FILE = "state.json";

const projectStatesSchema = z.record(
  z.string(),
  z.enum(["running", "stopped"]),
);
type ProjectStates = z.infer<typeof projectStatesSchema>;
type ProjectState = ProjectStates[string];

type ReadInput = { projectId: string; path: string; maxBytes: number };
type WriteInput = { projectId: string; path: string; content: string };

type StateStore = {
  read(): Promise<ProjectStates>;
  change(projectId: string, state: ProjectState | undefined): Promise<void>;
};

type FolderContext = {
  base: string;
  states: StateStore;
  envs: Map<string, Record<string, string>>;
  running: Map<string, Set<ChildProcess>>;
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCodeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function projectNotFound(projectId: string): DriverError {
  return new DriverError(
    "NOT_FOUND",
    `Project "${projectId}" does not exist: start it before this action.`,
  );
}

function statePath(base: string): string {
  return join(base, STATE_FILE);
}

function stateFailure(base: string, detail: string): DriverError {
  return new DriverError(
    "DOCKER_FAILED",
    `Cannot use "${statePath(base)}": ${detail}. Fix or remove that file, then try again.`,
  );
}

async function readStates(base: string): Promise<ProjectStates> {
  let raw: string;
  try {
    raw = await readFile(statePath(base), "utf8");
  } catch (error) {
    if (errorCodeOf(error) === "ENOENT") return {};
    throw stateFailure(base, messageOf(error));
  }
  try {
    return projectStatesSchema.parse(JSON.parse(raw));
  } catch (error) {
    throw stateFailure(base, messageOf(error));
  }
}

async function writeStates(base: string, states: ProjectStates): Promise<void> {
  try {
    await mkdir(base, { recursive: true });
    const text = `${JSON.stringify(states, null, 2)}\n`;
    await writeFile(statePath(base), text, "utf8");
  } catch (error) {
    throw stateFailure(base, messageOf(error));
  }
}

/** One writer at a time, so a start and a stop never drop each other's change. */
function createStateStore(base: string): StateStore {
  let queue: Promise<void> = Promise.resolve();
  return {
    read: () => readStates(base),
    change: (projectId, state) => {
      const step = async () => {
        const states = await readStates(base);
        if (state === undefined) delete states[projectId];
        else states[projectId] = state;
        await writeStates(base, states);
      };
      const run = queue.then(step, step);
      queue = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
}

function killProject(context: FolderContext, projectId: string): void {
  const children = context.running.get(projectId);
  if (!children) return;
  for (const child of children) killGroup(child, "SIGTERM");
  children.clear();
  context.running.delete(projectId);
}

async function startProject(
  context: FolderContext,
  request: ProjectStart,
): Promise<SpawnerResult<"project.start">> {
  assertProjectId(request.projectId);
  await mkdir(projectFolder(context.base, request.projectId), {
    recursive: true,
  });
  if (request.env !== undefined) {
    context.envs.set(request.projectId, request.env);
  }
  await context.states.change(request.projectId, "running");
  return { state: "running" };
}

async function stopProject(
  context: FolderContext,
  projectId: string,
): Promise<SpawnerResult<"project.stop">> {
  const states = await context.states.read();
  if (states[projectId] === undefined) throw projectNotFound(projectId);
  killProject(context, projectId);
  await context.states.change(projectId, "stopped");
  return { state: "stopped" };
}

async function inspectProject(
  context: FolderContext,
  projectId: string,
): Promise<SpawnerResult<"project.inspect">> {
  const states = await context.states.read();
  const state = states[projectId];
  if (state === undefined) throw projectNotFound(projectId);
  return { state };
}

async function removeProject(
  context: FolderContext,
  projectId: string,
  keepFiles: boolean,
): Promise<SpawnerResult<"project.remove">> {
  assertProjectId(projectId);
  killProject(context, projectId);
  await context.states.change(projectId, undefined);
  if (!keepFiles) {
    await rm(projectFolder(context.base, projectId), {
      recursive: true,
      force: true,
    });
  }
  return { state: "absent" };
}

async function execInFolder(
  context: FolderContext,
  input: ExecInput,
): Promise<SpawnerResult<"project.exec">> {
  const states = await context.states.read();
  if (states[input.projectId] !== "running") {
    throw projectNotFound(input.projectId);
  }
  const children =
    context.running.get(input.projectId) ?? new Set<ChildProcess>();
  context.running.set(input.projectId, children);
  return runCommand({
    ...input,
    base: context.base,
    env: { ...process.env, ...(context.envs.get(input.projectId) ?? {}) },
    children,
  });
}

async function openForRead(path: string, given: string): Promise<FileHandle> {
  try {
    return await open(path, "r");
  } catch (error) {
    if (errorCodeOf(error) === "ENOENT") {
      throw new DriverError(
        "NOT_FOUND",
        `Cannot read "${given}": the file does not exist in the project folder.`,
      );
    }
    throw new DriverError(
      "DOCKER_FAILED",
      `Cannot read "${given}": ${messageOf(error)}. Check the folder permissions.`,
    );
  }
}

async function readProjectFile(
  context: FolderContext,
  input: ReadInput,
): Promise<SpawnerResult<"project.file.read">> {
  const target = hostPath(context.base, input.projectId, input.path);
  const handle = await openForRead(target, input.path);
  try {
    const buffer = Buffer.alloc(input.maxBytes + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return {
      content: buffer
        .subarray(0, Math.min(bytesRead, input.maxBytes))
        .toString("utf8"),
      truncated: bytesRead > input.maxBytes,
    };
  } finally {
    await handle.close();
  }
}

async function writeProjectFile(
  context: FolderContext,
  input: WriteInput,
): Promise<SpawnerResult<"project.file.write">> {
  const target = hostPath(context.base, input.projectId, input.path);
  try {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, input.content, "utf8");
  } catch (error) {
    throw new DriverError(
      "DOCKER_FAILED",
      `Cannot write "${input.path}": ${messageOf(error)}. Check the folder permissions.`,
    );
  }
  return { bytes: Buffer.byteLength(input.content, "utf8") };
}

async function refuseEditor(): Promise<never> {
  throw new DriverError(
    "BAD_REQUEST",
    "The editor is not available in folder mode yet: open the project folder in your own editor.",
  );
}

/** A project as a folder of this computer, with the same shape as the Docker one. */
export function createFolderProjects(base: string) {
  const context: FolderContext = {
    base,
    states: createStateStore(base),
    envs: new Map(),
    running: new Map(),
  };
  return {
    start: (request: ProjectStart) => startProject(context, request),
    stop: (projectId: string) => stopProject(context, projectId),
    inspect: (projectId: string) => inspectProject(context, projectId),
    remove: (projectId: string, keepFiles: boolean) =>
      removeProject(context, projectId, keepFiles),
    startEditor: refuseEditor,
    exec: (input: ExecInput) => execInFolder(context, input),
    readFile: (input: ReadInput) => readProjectFile(context, input),
    writeFile: (input: WriteInput) => writeProjectFile(context, input),
  };
}
