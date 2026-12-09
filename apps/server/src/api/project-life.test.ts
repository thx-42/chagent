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
import type { Database } from "../db/database.ts";
import { project } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { stopIdleProjects } from "../projects/project-life.ts";
import { createSignedInApp } from "./testing.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

type Link = Pick<SpawnerLink, "request" | "connected">;
type Server = Awaited<ReturnType<typeof createSignedInApp>>;
type Send = (path: string, method: string, body?: unknown) => Promise<Response>;

const gibibyte = 1024 ** 3;
const minuteMs = 60_000;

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

function testLink() {
  const requests: LinkRequest[] = [];
  const link: Link = {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      requests.push(request);
      const result =
        request.type === "machine.describe"
          ? description
          : request.type === "machine.usage"
            ? usage
            : request.type === "project.remove"
              ? { state: "absent" }
              : { state: "running" };
      return result as SpawnerResult<R["type"]>;
    },
  };
  return { link, requests };
}

let server: Server;
let link: Link;
let requests: LinkRequest[];
let send: Send;

beforeEach(async () => {
  const made = testLink();
  link = made.link;
  requests = made.requests;
  server = await createSignedInApp({
    links: { of: () => link as SpawnerLink },
  });
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
  await refreshLocalMachine(server.db, link);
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
  send = (path, method, body) =>
    server.browser.get(`${base}${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  requests.length = 0;
});

afterEach(async () => {
  await server.cleanup();
});

async function create(
  name: string,
  options: { idleMinutes?: number | null; size?: "small" | "medium" } = {},
): Promise<Project> {
  const body = {
    name,
    machineId: "local",
    source: { kind: "empty" },
    size: options.size ?? "medium",
    ...(options.idleMinutes !== undefined && {
      idleMinutes: options.idleMinutes,
    }),
  };
  return projectSchema.parse(await (await send("", "POST", body)).json());
}

function setLastActive(db: Database, projectId: string, at: Date): void {
  db.update(project)
    .set({ lastActiveAt: at })
    .where(eq(project.id, projectId))
    .run();
}

test("archives a running project, then restores it to stopped", async () => {
  const created = await create("kumo-web");
  expect((await send(`/${created.id}/start`, "POST")).status).toBe(200);

  const response = await send(`/${created.id}/archive`, "POST");

  expect(response.status).toBe(200);
  expect(powerSchema.parse(await response.json()).project.state).toBe(
    "archived",
  );
  expect(
    requests.filter(
      (request) =>
        request.type === "project.stop" || request.type === "project.remove",
    ),
  ).toMatchObject([
    { type: "project.stop", projectId: created.id },
    { type: "project.remove", projectId: created.id, keepFiles: true },
  ]);

  const patched = await send(`/${created.id}`, "PATCH", { name: "kumo-api" });
  expect(patched.status).toBe(409);
  expect(errorSchema.parse(await patched.json()).code).toBe("PROJECT_ARCHIVED");

  const restored = await send(`/${created.id}/restore`, "POST");
  expect(restored.status).toBe(200);
  expect(powerSchema.parse(await restored.json()).project.state).toBe(
    "stopped",
  );
});

test("deletes only when its name is typed again", async () => {
  const created = await create("kumo-web");

  const refused = await send(`/${created.id}`, "DELETE", { confirm: "kumo" });
  expect(refused.status).toBe(400);
  expect(errorSchema.parse(await refused.json()).code).toBe("PROJECT_CONFIRM");
  expect(requests).toEqual([]);

  const deleted = await send(`/${created.id}`, "DELETE", {
    confirm: "kumo-web",
  });
  expect(deleted.status).toBe(204);
  expect(requests).toMatchObject([
    { type: "project.remove", projectId: created.id, keepFiles: false },
  ]);

  const list = z
    .object({ projects: z.array(projectSchema) })
    .parse(await (await send("", "GET")).json());
  expect(list.projects).toEqual([]);
});

test("stops only a running project idle past its idleMinutes", async () => {
  const stale = await create("stale-project", {
    idleMinutes: 15,
    size: "small",
  });
  const fresh = await create("fresh-project", {
    idleMinutes: 15,
    size: "small",
  });
  const never = await create("never-project", {
    idleMinutes: null,
    size: "small",
  });
  for (const one of [stale, fresh, never]) {
    expect((await send(`/${one.id}/start`, "POST")).status).toBe(200);
  }
  const now = new Date();
  setLastActive(server.db, stale.id, new Date(now.getTime() - 20 * minuteMs));
  setLastActive(server.db, fresh.id, new Date(now.getTime() - 5 * minuteMs));
  setLastActive(server.db, never.id, new Date(now.getTime() - 20 * minuteMs));
  requests.length = 0;

  const stopped = await stopIdleProjects(
    server.db,
    { of: () => link as SpawnerLink },
    now,
  );

  expect(stopped).toEqual([stale.id]);
  expect(requests).toMatchObject([
    { type: "project.stop", projectId: stale.id },
  ]);
  const states = new Map(
    server.db
      .select({ id: project.id, state: project.state })
      .from(project)
      .all()
      .map((row) => [row.id, row.state]),
  );
  expect(states.get(stale.id)).toBe("stopped");
  expect(states.get(fresh.id)).toBe("running");
  expect(states.get(never.id)).toBe("running");
});
