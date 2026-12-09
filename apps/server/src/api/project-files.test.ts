import {
  defaultLocale,
  type MachineDescription,
  type MachineUsage,
  type Project,
  projectFileSchema,
  projectSchema,
  projectTreeSchema,
  type SpawnerRequest,
  type SpawnerResult,
  savedProjectFileSchema,
  workspaceSchema,
} from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { createSignedInApp } from "./testing.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

type Link = Pick<SpawnerLink, "request" | "connected">;
type Server = Awaited<ReturnType<typeof createSignedInApp>>;

const gibibyte = 1024 ** 3;
const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 8,
  memoryBytes: 16 * gibibyte,
  diskBytes: 500 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: true,
  lanIsolated: true,
  isolation: "container",
};

const usage: MachineUsage = {
  cpuPercent: 5,
  memoryUsedBytes: gibibyte,
  diskUsedBytes: 30 * gibibyte,
};

const input = {
  name: "kumo-web",
  machineId: "local",
  source: { kind: "empty" },
  size: "medium",
};

const ok = {
  exitCode: 0,
  stdout: "",
  stderr: "",
  truncated: false,
  timedOut: false,
  durationMs: 1,
};

type LinkState = {
  connected: boolean;
  git: boolean;
  tree: string[];
  files: Map<string, string>;
};

function execAnswer(command: string, state: LinkState) {
  if (command.includes("git ls-files")) {
    return state.git
      ? { ...ok, stdout: state.tree.map((path) => `${path}\0`).join("") }
      : { ...ok, exitCode: 128, stderr: "fatal: not a git repository" };
  }
  if (command.startsWith("find .")) {
    return {
      ...ok,
      stdout: state.tree.map((path) => `./${path}\0`).join(""),
    };
  }
  return { ...ok, exitCode: 1, stderr: `unexpected command: ${command}` };
}

function answer(request: LinkRequest, state: LinkState): unknown {
  if (request.type === "machine.describe") return description;
  if (request.type === "machine.usage") return usage;
  if (request.type === "project.exec") {
    return execAnswer(request.command, state);
  }
  if (request.type === "project.file.read") {
    const content = state.files.get(request.path);
    if (content === undefined) {
      throw new AppError("COMPUTER_NOT_FOUND", "computers:errors.spawner", {
        params: { detail: `Cannot read "${request.path}"` },
      });
    }
    return { content, truncated: false };
  }
  if (request.type === "project.file.write") {
    state.files.set(request.path, request.content);
    return { bytes: new TextEncoder().encode(request.content).length };
  }
  return { state: "running" };
}

let server: Server;
let link: Link;
let requests: LinkRequest[];
let state: LinkState;

beforeEach(async () => {
  state = {
    connected: true,
    git: true,
    tree: [],
    files: new Map(),
  };
  requests = [];
  link = {
    connected: () => state.connected,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      requests.push(request);
      return answer(request, state) as SpawnerResult<R["type"]>;
    },
  };
  server = await createSignedInApp({
    links: { of: () => link as SpawnerLink },
  });
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
  await refreshLocalMachine(server.db, link);
});

afterEach(async () => {
  await server.cleanup();
});

/** A workspace of the first account, and a sender for its project routes. */
async function openProject() {
  const workspaceId = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  const base = `/api/workspaces/${workspaceId}/projects`;
  const send = (path: string, method: string, body?: unknown) =>
    server.browser.get(`${base}${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  const created: Project = projectSchema.parse(
    await (await send("", "POST", input)).json(),
  );
  return { send, created };
}

async function runningProject() {
  const { send, created } = await openProject();
  expect((await send(`/${created.id}/start`, "POST")).status).toBe(200);
  return { send, id: created.id };
}

function contentUrl(id: string, path: string) {
  return `/${id}/files/content?path=${encodeURIComponent(path)}`;
}

test("lists a git repository's files and ignores a path above the workspace", async () => {
  const { send, id } = await runningProject();
  state.tree = ["src/a.ts", "../x", "b.md", "src/c.css"];

  const response = await send(`/${id}/files`, "GET");

  expect(response.status).toBe(200);
  expect(projectTreeSchema.parse(await response.json())).toEqual({
    files: ["src/a.ts", "b.md", "src/c.css"],
    truncated: false,
  });
  expect(
    requests.some(
      (request) =>
        request.type === "project.exec" &&
        request.command.includes("git ls-files"),
    ),
  ).toBe(true);
});

test("saves a file no one changed since it was read", async () => {
  const { send, id } = await runningProject();
  state.files.set("src/app.ts", "const x = 1;\n");
  const read = projectFileSchema.parse(
    await (await send(contentUrl(id, "src/app.ts"), "GET")).json(),
  );

  const response = await send(contentUrl(id, "src/app.ts"), "PUT", {
    content: "const x = 2;\n",
    baseVersion: read.version,
  });

  expect(response.status).toBe(200);
  const saved = savedProjectFileSchema.parse(await response.json());
  expect(saved.outcome).toBe("saved");
  expect(saved.file.content).toBe("const x = 2;\n");
  expect(state.files.get("src/app.ts")).toBe("const x = 2;\n");
});

test("creates a new file without conflict markers, whatever its base", async () => {
  const { send, id } = await runningProject();
  const body = { content: "export {};\n", baseVersion: "" };
  const response = await send(contentUrl(id, "src/new.ts"), "PUT", body);
  const saved = savedProjectFileSchema.parse(await response.json());
  expect(saved.outcome).toBe("saved");
  expect(state.files.get("src/new.ts")).toBe("export {};\n");
});

test("merges a save with a line another writer changed elsewhere", async () => {
  const { send, id } = await runningProject();
  state.files.set("README.md", "alpha\nbeta\ngamma\n");
  const read = projectFileSchema.parse(
    await (await send(contentUrl(id, "README.md"), "GET")).json(),
  );
  state.files.set("README.md", "alpha\nbeta\ngamma\nomega\n");

  const response = await send(contentUrl(id, "README.md"), "PUT", {
    content: "ALPHA\nbeta\ngamma\n",
    baseVersion: read.version,
  });

  expect(response.status).toBe(200);
  const saved = savedProjectFileSchema.parse(await response.json());
  expect(saved.outcome).toBe("merged");
  expect(saved.file.content).toBe("ALPHA\nbeta\ngamma\nomega\n");
  expect(state.files.get("README.md")).toBe(saved.file.content);
});

test("writes conflict markers when both writers changed the same line", async () => {
  const { send, id } = await runningProject();
  state.files.set("notes.txt", "one\ntwo\nthree\n");
  const read = projectFileSchema.parse(
    await (await send(contentUrl(id, "notes.txt"), "GET")).json(),
  );
  state.files.set("notes.txt", "one\ntheirs\nthree\n");

  const response = await send(contentUrl(id, "notes.txt"), "PUT", {
    content: "one\nours\nthree\n",
    baseVersion: read.version,
  });

  const saved = savedProjectFileSchema.parse(await response.json());
  expect(saved.outcome).toBe("conflict");
  expect(saved.file.content).toContain("<<<<<<<");
  expect(saved.file.content).toContain("=======");
  expect(saved.file.content).toContain(">>>>>>>");
  expect(saved.file.content).toContain("ours");
  expect(saved.file.content).toContain("theirs");
  expect(state.files.get("notes.txt")).toBe(saved.file.content);
});

test("refuses a path above the workspace without asking the spawner", async () => {
  const { send, id } = await runningProject();
  const before = requests.length;

  const response = await send(contentUrl(id, "../etc/passwd"), "GET");

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVALID_REQUEST" });
  expect(requests.length).toBe(before);
});

test("refuses the files of a project that is not running", async () => {
  const { send, created } = await openProject();
  const before = requests.length;

  const response = await send(`/${created.id}/files`, "GET");

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({
    code: "PROJECT_NOT_RUNNING",
  });
  expect(requests.length).toBe(before);
});
