import {
  defaultLocale,
  type MachineDescription,
  type MachineUsage,
  type Project,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceSchema,
} from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import type { SpawnerLink } from "../computers/link.ts";
import { machine } from "../db/schema.ts";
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

const powerSchema = z.object({ project: projectSchema });
const errorSchema = z.object({ code: z.string(), message: z.string() });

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

function testLink(options: { connected?: boolean } = {}) {
  const state = { connected: options.connected ?? true };
  const requests: LinkRequest[] = [];
  const link: Link = {
    connected: () => state.connected,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      requests.push(request);
      const result =
        request.type === "machine.describe"
          ? description
          : request.type === "machine.usage"
            ? usage
            : { state: "running" };
      return result as SpawnerResult<R["type"]>;
    },
  };
  return { link, requests, state };
}

let server: Server;
let local: ReturnType<typeof testLink>;
let remote: ReturnType<typeof testLink>;

beforeEach(async () => {
  local = testLink();
  remote = testLink();
  server = await createSignedInApp({
    links: {
      of: (machineId) =>
        (machineId === "B" ? remote.link : local.link) as SpawnerLink,
    },
  });
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
  await refreshLocalMachine(server.db, local.link);
  const now = new Date();
  server.db
    .insert(machine)
    .values({
      id: "B",
      name: "B",
      kind: "ssh",
      state: "online",
      description,
      updatedAt: now,
      createdAt: now,
    })
    .run();
});

afterEach(async () => {
  await server.cleanup();
});

/** A workspace of the first account, its project sender, and a project on B. */
async function openProject(name: string) {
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
    await (
      await send("", "POST", {
        name,
        machineId: "B",
        source: { kind: "empty" },
        size: "medium",
      })
    ).json(),
  );
  return { send, created };
}

test("sends a project's requests to its own machine's link", async () => {
  const { send, created } = await openProject("kumo-remote");

  const response = await send(`/${created.id}/start`, "POST");

  expect(response.status).toBe(200);
  expect(powerSchema.parse(await response.json()).project.state).toBe(
    "running",
  );
  expect(
    remote.requests.find((request) => request.type === "project.start"),
  ).toMatchObject({ projectId: created.id });
  expect(
    local.requests.some(
      (request) =>
        request.type === "project.start" && request.projectId === created.id,
    ),
  ).toBe(false);
});

test("refuses a project whose machine is offline", async () => {
  remote.state.connected = false;
  const { send, created } = await openProject("kumo-offline");

  const response = await send(`/${created.id}/start`, "POST");

  expect(response.status).toBe(409);
  expect(errorSchema.parse(await response.json()).code).toBe("MACHINE_OFFLINE");
  expect(remote.requests).toEqual([]);
});
