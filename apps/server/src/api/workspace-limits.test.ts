import {
  defaultLocale,
  type MachineDescription,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceLimitsViewSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { member } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { createSignedInApp } from "./testing.ts";

type Server = Awaited<ReturnType<typeof createSignedInApp>>;

const gibibyte = 1024 ** 3;

const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 16,
  memoryBytes: 32 * gibibyte,
  diskBytes: 500 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: false,
  lanIsolated: true,
};

let server: Server;

beforeEach(async () => {
  const link = {
    connected: () => true,
    async request<R extends { type: SpawnerRequest["type"] }>(request: R) {
      const result =
        request.type === "machine.describe"
          ? description
          : request.type === "machine.usage"
            ? { cpuPercent: 1, memoryUsedBytes: 0, diskUsedBytes: 0 }
            : { state: "running" };
      return result as SpawnerResult<R["type"]>;
    },
  } as SpawnerLink;
  server = await createSignedInApp({ links: { of: () => link } });
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
  await refreshLocalMachine(server.db, link);
});

afterEach(async () => {
  await server.cleanup();
});

/** A new workspace, its request sender and a way to add small projects (2 CPU, 4 GB). */
async function workspace() {
  const id = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  const send = (path: string, method: string, body?: unknown) =>
    server.browser.get(`/api/workspaces/${id}${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  const add = async (name: string) =>
    projectSchema.parse(
      await (
        await send("/projects", "POST", {
          name,
          machineId: "local",
          source: { kind: "empty" },
          size: "small",
        })
      ).json(),
    ).id;
  return { id, send, add };
}

test("refuses a project past the workspace's memory, naming what to stop", async () => {
  const { send, add } = await workspace();
  const limits = { memoryBytes: 6 * gibibyte, cpus: null };
  expect((await send("/limits", "PUT", limits)).status).toBe(200);
  const web = await add("kumo-web");
  const api = await add("kumo-api");
  expect((await send(`/projects/${web}/start`, "POST")).status).toBe(200);

  const refused = await send(`/projects/${api}/start`, "POST");
  expect(refused.status).toBe(409);
  const body = (await refused.json()) as { code: string; message: string };
  expect(body.code).toBe("WORKSPACE_LIMIT");
  expect(body.message).toContain("Éteins l’un de ces projets");
  expect(body.message).toContain("kumo-web 4.0");

  const view = workspaceLimitsViewSchema.parse(
    await (await send("/limits", "GET")).json(),
  );
  expect(view.used).toEqual({ memoryBytes: 4 * gibibyte, cpus: 2 });
});

test("counts the project's browser against the workspace's memory", async () => {
  const { send, add } = await workspace();
  const limits = { memoryBytes: 4.5 * gibibyte, cpus: null };
  await send("/limits", "PUT", limits);
  const web = await add("kumo-web");
  await send(`/projects/${web}/start`, "POST");

  const refused = await send(`/projects/${web}/browser`, "POST");
  expect(refused.status).toBe(409);
  expect(await refused.json()).toMatchObject({ code: "WORKSPACE_LIMIT" });
});

test("refuses past the processors, and changes nothing without limits", async () => {
  const { send, add } = await workspace();
  const [a, b] = [await add("a"), await add("b")];
  expect((await send(`/projects/${a}/start`, "POST")).status).toBe(200);
  expect((await send(`/projects/${b}/start`, "POST")).status).toBe(200);
  await send(`/projects/${b}/stop`, "POST");

  await send("/limits", "PUT", { memoryBytes: null, cpus: 3 });
  const refused = await send(`/projects/${b}/start`, "POST");
  expect(refused.status).toBe(409);
  expect(((await refused.json()) as { message: string }).message).toContain(
    "a 2",
  );
});

test("lets only the workspace's owners change its limits", async () => {
  const { id, send } = await workspace();
  server.db
    .update(member)
    .set({ role: "member" })
    .where(eq(member.workspaceId, id))
    .run();

  const view = workspaceLimitsViewSchema.parse(
    await (await send("/limits", "GET")).json(),
  );
  expect(view).toMatchObject({ canEdit: false, limits: { memoryBytes: null } });
  const refused = await send("/limits", "PUT", { memoryBytes: 1, cpus: 1 });
  expect(refused.status).toBe(403);
  const cap = { monthlyTokenCap: 10, inputPricePerMillion: null };
  const capRefused = await send("/providers/x/limits", "PUT", {
    ...cap,
    outputPricePerMillion: null,
  });
  expect(capRefused.status).toBe(403);
});
