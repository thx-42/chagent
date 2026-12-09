import {
  defaultLocale,
  type MachineDescription,
  projectPortsSchema,
  projectRunCommandSchema,
  projectSchema,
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
const exec = {
  exitCode: 0,
  stdout: "",
  stderr: "",
  truncated: false,
  timedOut: false,
  durationMs: 1,
};

let server: Awaited<ReturnType<typeof createSignedInApp>>;
/** What the container answers, by command. */
let outputs: Record<string, typeof exec>;

beforeEach(async () => {
  outputs = {};
  const link: Pick<SpawnerLink, "request" | "connected"> = {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      let answer: unknown = { state: "running" };
      if (request.type === "machine.describe") answer = description;
      if (request.type === "machine.usage") {
        answer = { cpuPercent: 5, memoryUsedBytes: gibibyte, diskUsedBytes: 0 };
      }
      if (request.type === "project.exec") {
        answer = outputs[request.command] ?? { ...exec, exitCode: 1 };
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

function patch(path: string, body: unknown) {
  return server.browser.get(path, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function runningProject(): Promise<string> {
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
  return `${base}/${created.id}`;
}

test("detects the dev command, then answers the project's own", async () => {
  outputs["cat package.json"] = {
    ...exec,
    stdout: JSON.stringify({ scripts: { dev: "vite" } }),
  };
  outputs["ls -1A"] = {
    ...exec,
    stdout: ".git\npackage.json\npnpm-lock.yaml\nsrc\n",
  };
  const project = await runningProject();

  const detected = await server.browser.get(`${project}/run-command`);
  expect(projectRunCommandSchema.parse(await detected.json())).toEqual({
    command: "pnpm dev",
    detected: true,
  });

  const patched = await patch(project, {
    runCommand: "pnpm dev --host",
  });
  expect(projectSchema.parse(await patched.json()).runCommand).toBe(
    "pnpm dev --host",
  );
  const own = await server.browser.get(`${project}/run-command`);
  expect(projectRunCommandSchema.parse(await own.json())).toEqual({
    command: "pnpm dev --host",
    detected: false,
  });

  const cleared = await patch(project, { runCommand: null });
  expect(projectSchema.parse(await cleared.json()).runCommand).toBeNull();
});

test("detects nothing when package.json is missing", async () => {
  const project = await runningProject();

  const response = await server.browser.get(`${project}/run-command`);

  expect(projectRunCommandSchema.parse(await response.json())).toEqual({
    command: null,
    detected: true,
  });
});

test("lists the ports listening in the container", async () => {
  outputs["cat /proc/net/tcp /proc/net/tcp6 2>/dev/null"] = {
    ...exec,
    stdout: [
      "  sl  local_address rem_address   st tx_queue rx_queue",
      "   0: 00000000:1435 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000 0 41255 1",
      "   1: 0200A8C0:A2B4 0100A8C0:01BB 01 00000000:00000000 02:000A7B2C 00000000  1000 0 41377 2",
    ].join("\n"),
  };
  const project = await runningProject();

  const response = await server.browser.get(`${project}/ports`);

  expect(response.status).toBe(200);
  expect(projectPortsSchema.parse(await response.json())).toEqual({
    ports: [{ port: 5173, address: "0.0.0.0" }],
  });
});
