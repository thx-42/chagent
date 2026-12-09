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
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import type { SpawnerLink } from "../computers/link.ts";
import { project } from "../db/schema.ts";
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

function testLink(
  options: {
    connected?: boolean;
    failStart?: boolean;
    failClone?: boolean;
  } = {},
) {
  const state = {
    connected: options.connected ?? true,
    failStart: options.failStart ?? false,
    failClone: options.failClone ?? false,
  };
  const requests: LinkRequest[] = [];
  const link: Link = {
    connected: () => state.connected,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      requests.push(request);
      if (state.failStart && request.type === "project.start") {
        throw new Error("docker refused the container");
      }
      const result =
        request.type === "machine.describe"
          ? description
          : request.type === "machine.usage"
            ? usage
            : request.type === "project.exec"
              ? execResultOf(request.command, state.failClone)
              : { state: "running" };
      return result as SpawnerResult<R["type"]>;
    },
  };
  return { link, requests, state };
}

function execResultOf(command: string, failClone: boolean) {
  if (!command.startsWith("git clone")) return { ...ok, exitCode: 1 };
  if (failClone) {
    return { ...ok, exitCode: 128, stderr: "fatal: repository not found" };
  }
  return ok;
}

let server: Server;
let link: Link;
let requests: LinkRequest[];
let linkState: { connected: boolean; failStart: boolean; failClone: boolean };

beforeEach(async () => {
  const made = testLink();
  link = made.link;
  requests = made.requests;
  linkState = made.state;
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

/** A workspace of the first account, its project sender, and one medium project. */
async function openProject(
  name = input.name,
  source: Project["source"] = { kind: "empty" },
) {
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
    await (await send("", "POST", { ...input, name, source })).json(),
  );
  return { send, created };
}

test("starts a medium project with the machine's resources", async () => {
  const { send, created } = await openProject();

  const response = await send(`/${created.id}/start`, "POST");

  expect(response.status).toBe(200);
  expect(powerSchema.parse(await response.json()).project.state).toBe(
    "running",
  );
  expect(
    requests.find((request) => request.type === "project.start"),
  ).toMatchObject({
    projectId: created.id,
    image: "chagent-dev",
    cpus: 4,
    memoryBytes: 8 * gibibyte,
    gvisor: true,
    localNetwork: false,
  });
});

test("changes the local network only while the project is stopped", async () => {
  const { send, created } = await openProject();
  await send(`/${created.id}/start`, "POST");
  const refused = await send(`/${created.id}`, "PATCH", { localNetwork: true });
  expect(refused.status).toBe(409);
  expect(errorSchema.parse(await refused.json())).toMatchObject({
    code: "PROJECT_RUNNING",
    message: "Éteins le projet avant de changer son accès au réseau local.",
  });

  await send(`/${created.id}/stop`, "POST");
  const changed = await send(`/${created.id}`, "PATCH", { localNetwork: true });
  expect(changed.status).toBe(200);
  requests.length = 0;
  await send(`/${created.id}/start`, "POST");
  expect(
    requests.find((request) => request.type === "project.start"),
  ).toMatchObject({ localNetwork: true });
});

test("refuses a project the machine has no room for, then starts it after a stop", async () => {
  const { send, created } = await openProject();
  expect((await send(`/${created.id}/start`, "POST")).status).toBe(200);

  const second = projectSchema.parse(
    await (await send("", "POST", { ...input, name: "kumo-api" })).json(),
  );
  const refused = await send(`/${second.id}/start`, "POST");
  expect(refused.status).toBe(409);
  const refusal = errorSchema.parse(await refused.json());
  expect(refusal).toMatchObject({ code: "PROJECT_NO_ROOM" });
  expect(refusal.message).toContain("6.0");
  expect(refusal.message).toContain("8.0");

  expect((await send(`/${created.id}/stop`, "POST")).status).toBe(200);
  const retried = await send(`/${second.id}/start`, "POST");
  expect(retried.status).toBe(200);
  expect(powerSchema.parse(await retried.json()).project.state).toBe("running");
});

test("marks the project in error when the spawner fails", async () => {
  const { send, created } = await openProject();
  linkState.failStart = true;

  const response = await send(`/${created.id}/start`, "POST");

  expect(response.status).toBe(500);
  expect(
    server.db
      .select({ state: project.state })
      .from(project)
      .where(eq(project.id, created.id))
      .get(),
  ).toMatchObject({ state: "error" });
});

test("marks the project in error when the clone fails", async () => {
  const { send, created } = await openProject("kumo-web", {
    kind: "clone",
    url: "https://github.com/example/repo.git",
  });
  linkState.failClone = true;

  const response = await send(`/${created.id}/start`, "POST");

  expect(response.status).toBe(409);
  const failure = errorSchema.parse(await response.json());
  expect(failure.code).toBe("PROJECT_CLONE_FAILED");
  expect(failure.message).toContain("repository not found");
  expect(
    server.db
      .select({ state: project.state })
      .from(project)
      .where(eq(project.id, created.id))
      .get(),
  ).toMatchObject({ state: "error" });
});

test("refuses to start when the spawner is not connected", async () => {
  const { send, created } = await openProject();
  linkState.connected = false;

  const response = await send(`/${created.id}/start`, "POST");

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: "MACHINE_OFFLINE" });
});

test("stops a running project", async () => {
  const { send, created } = await openProject();
  await send(`/${created.id}/start`, "POST");

  const response = await send(`/${created.id}/stop`, "POST");

  expect(response.status).toBe(200);
  expect(powerSchema.parse(await response.json()).project.state).toBe(
    "stopped",
  );
  expect(
    requests.find((request) => request.type === "project.stop"),
  ).toMatchObject({ projectId: created.id });
});
