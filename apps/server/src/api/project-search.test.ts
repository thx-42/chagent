import {
  defaultLocale,
  type MachineDescription,
  type MachineUsage,
  projectSchema,
  projectSearchSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceSchema,
} from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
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
const exec = {
  exitCode: 0,
  stdout: "",
  stderr: "",
  truncated: false,
  timedOut: false,
  durationMs: 1,
};

function rgMatch(path: string, line: number, text: string, start: number) {
  return JSON.stringify({
    type: "match",
    data: {
      path: { text: path },
      lines: { text: `${text}\n` },
      line_number: line,
      absolute_offset: 0,
      submatches: [{ match: { text: "x" }, start, end: start + 1 }],
    },
  });
}

let server: Server;
let commands: string[];
let searchResult: typeof exec;

beforeEach(async () => {
  commands = [];
  searchResult = exec;
  const link: Pick<SpawnerLink, "request" | "connected"> = {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      let answer: unknown = { state: "running" };
      if (request.type === "machine.describe") answer = description;
      if (request.type === "machine.usage") answer = usage;
      if (request.type === "project.exec") {
        commands.push(request.command);
        answer = request.command.startsWith("rg ") ? searchResult : exec;
      }
      return answer as SpawnerResult<R["type"]>;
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

async function search(query: string, flags = "") {
  const workspace = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  );
  const base = `/api/workspaces/${workspace.id}/projects`;
  const created = projectSchema.parse(
    await (
      await server.browser.post(base, {
        name: "kumo-web",
        machineId: "local",
        source: { kind: "empty" },
        size: "medium",
      })
    ).json(),
  );
  await server.browser.post(`${base}/${created.id}/start`, {});
  return server.browser.get(
    `${base}/${created.id}/search?q=${encodeURIComponent(query)}${flags}`,
  );
}

test("reads matches with their path, line and column", async () => {
  searchResult = {
    ...exec,
    stdout: [
      JSON.stringify({ type: "begin", data: { path: { text: "a.ts" } } }),
      rgMatch("src/a.ts", 3, "const booking = 1;", 6),
      rgMatch("./src/b.ts", 12, "é booking", 3),
      rgMatch("README.md", 1, "booking", 0),
      JSON.stringify({ type: "summary", data: {} }),
    ].join("\n"),
  };

  const response = await search("booking");

  expect(response.status).toBe(200);
  expect(projectSearchSchema.parse(await response.json())).toEqual({
    matches: [
      { path: "src/a.ts", line: 3, column: 7, text: "const booking = 1;" },
      { path: "src/b.ts", line: 12, column: 3, text: "é booking" },
      { path: "README.md", line: 1, column: 1, text: "booking" },
    ],
    truncated: false,
  });
  expect(commands.at(-1)).toContain("--fixed-strings --ignore-case");
});

test("answers an empty list when ripgrep finds nothing", async () => {
  searchResult = { ...exec, exitCode: 1 };

  const response = await search("nothing", "&case=1&regex=1");

  expect(response.status).toBe(200);
  expect(projectSearchSchema.parse(await response.json())).toEqual({
    matches: [],
    truncated: false,
  });
  expect(commands.at(-1)).not.toContain("--fixed-strings");
  expect(commands.at(-1)).not.toContain("--ignore-case");
});

test("refuses a pattern ripgrep cannot read", async () => {
  searchResult = { ...exec, exitCode: 2, stderr: "regex parse error" };

  const response = await search("(", "&regex=1");

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    code: "PROJECT_SEARCH_FAILED",
  });
});

test("escapes an apostrophe in the pattern for the shell", async () => {
  await search("it's");

  expect(commands.at(-1)).toContain("-- 'it'\\''s'");
});
