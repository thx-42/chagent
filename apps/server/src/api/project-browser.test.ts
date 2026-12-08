import {
  defaultLocale,
  type MachineDescription,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { machine } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { reservedOn } from "../projects/project-power.ts";
import { createSignedInApp } from "./testing.ts";

type Server = Awaited<ReturnType<typeof createSignedInApp>>;
type Sent = { type: SpawnerRequest["type"]; projectId?: string };

const gibibyte = 1024 ** 3;

const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 8,
  memoryBytes: 16 * gibibyte,
  diskBytes: 500 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: false,
  lanIsolated: true,
};

let server: Server;
let sent: Sent[];

beforeEach(async () => {
  sent = [];
  const link = {
    connected: () => true,
    async request<R extends { type: SpawnerRequest["type"] }>(request: R) {
      sent.push(request);
      const result =
        request.type === "machine.describe"
          ? description
          : request.type === "machine.usage"
            ? { cpuPercent: 1, memoryUsedBytes: 0, diskUsedBytes: 0 }
            : request.type === "project.browser.open"
              ? {}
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

/** A started medium project (8 GB) of a new workspace, and its sender. */
async function runningProject() {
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
  const created = projectSchema.parse(
    await (
      await send("", "POST", {
        name: "kumo-web",
        machineId: "local",
        source: { kind: "empty" },
        size: "medium",
      })
    ).json(),
  );
  const at = `/${created.id}/browser`;
  return { send, at, id: created.id };
}

test("counts 1 GB for the browser while it runs, until the project stops", async () => {
  const { send, at, id } = await runningProject();
  expect((await send(at, "POST")).status).toBe(409);

  await send(`/${id}/start`, "POST");
  expect(reservedOn(server.db, "local")).toBe(8 * gibibyte);
  expect((await send(at, "POST")).status).toBe(204);
  expect(reservedOn(server.db, "local")).toBe(9 * gibibyte);
  expect(sent).toContainEqual(
    expect.objectContaining({ type: "project.browser.start", projectId: id }),
  );

  const page = { url: "http://localhost:5173/" };
  expect((await send(`${at}/navigate`, "POST", page)).status).toBe(204);
  expect(sent).toContainEqual(
    expect.objectContaining({ type: "project.browser.open", mobile: false }),
  );
  const file = { url: "file:///etc/passwd" };
  expect((await send(`${at}/navigate`, "POST", file)).status).toBe(400);

  await send(`/${id}/stop`, "POST");
  expect(reservedOn(server.db, "local")).toBe(0);
});

test("refuses the browser when the machine lacks 1 GB, then stops it", async () => {
  const { send, at, id } = await runningProject();
  await send(`/${id}/start`, "POST");
  // 16 GB, minus the project's 8: half a gigabyte left.
  server.db
    .update(machine)
    .set({ reservedMemoryBytes: 7.5 * gibibyte })
    .where(eq(machine.id, "local"))
    .run();

  const refused = await send(at, "POST");
  expect(refused.status).toBe(409);
  expect(await refused.json()).toMatchObject({ code: "PROJECT_NO_ROOM" });
  expect(reservedOn(server.db, "local")).toBe(8 * gibibyte);

  server.db
    .update(machine)
    .set({ reservedMemoryBytes: 0 })
    .where(eq(machine.id, "local"))
    .run();
  expect((await send(at, "POST")).status).toBe(204);
  expect((await send(at, "DELETE")).status).toBe(204);
  expect(reservedOn(server.db, "local")).toBe(8 * gibibyte);
});
