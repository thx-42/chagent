import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";
import {
  type MachineDescription,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  vmAccountSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import pino from "pino";
import { utils } from "ssh2";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { machine, project } from "../db/schema.ts";
import { instanceAdminId } from "../machines/admin.ts";
import type { MachineInstallDeps } from "../machines/install-on-machine.ts";
import { createMachineLinks } from "../machines/machine-links.ts";
import { type FakeBoat, startFakeBoat } from "../machines/vm/boat-testing.ts";
import { personWithItem } from "../safe/testing-items.ts";
import { createSignedInApp } from "./testing.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

const apiKey = "boat_secret-api-key-0123456789";
const gibibyte = 1024 ** 3;
const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 2,
  memoryBytes: 3.8 * gibibyte,
  diskBytes: 51 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: false,
  lanIsolated: true,
};

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let fake: FakeBoat;
let bundleDir: string;
let requests: LinkRequest[];
let tunnels: string[];
let logs: string[];
let clientPrivateKey: string;

/** chagent-node as the server sees it once connected back: it answers. */
const link = {
  connected: () => true,
  async request<R extends LinkRequest>(
    request: R,
  ): Promise<SpawnerResult<R["type"]>> {
    requests.push(request);
    const result =
      request.type === "machine.describe"
        ? description
        : request.type === "machine.usage"
          ? { cpuPercent: 1, memoryUsedBytes: gibibyte, diskUsedBytes: 0 }
          : { state: "running" };
    return result as SpawnerResult<R["type"]>;
  },
};

beforeEach(async () => {
  const clientKey = utils.generateKeyPairSync("ed25519");
  fake = await startFakeBoat({ apiKey, clientKey });
  bundleDir = await mkdtemp(join(tmpdir(), "chagent-boat-"));
  const bundlePath = join(bundleDir, "chagent-node.mjs");
  await writeFile(bundlePath, "console.log('chagent-node');\n");
  requests = [];
  tunnels = [];
  logs = [];
  const sink = new Writable({
    write(chunk, _encoding, done) {
      logs.push(String(chunk));
      done();
    },
  });
  const install: MachineInstallDeps = {
    bundlePath,
    vm: { boatUrl: fake.url, pollMs: 10, bootTimeoutMs: 5_000 },
    tunnels: {
      ensure: (id) => tunnels.push(`ensure ${id}`),
      forget: async (id) => {
        tunnels.push(`forget ${id}`);
      },
    },
  };
  server = await createSignedInApp({
    links: { of: () => link as unknown as SpawnerLink },
    machineInstall: install,
    logger: pino({ level: "debug" }, sink),
  });
  install.links = createMachineLinks({
    db: server.db,
    localToken: "local-test-token",
    logger: pino({ level: "silent" }),
  });
  clientPrivateKey = clientKey.private;
});

afterEach(async () => {
  await server.cleanup();
  await fake.close();
  await rm(bundleDir, { recursive: true, force: true });
});

async function json(response: Response) {
  return (await response.json()) as unknown;
}

/** A workspace with a boat account, and a small project on it. */
async function boatProject() {
  const workspaceId = workspaceSchema.parse(
    await json(
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      }),
    ),
  ).id;
  const userId = instanceAdminId(server.db) ?? "";
  const item = (name: string, value: string, genre: "token" | "ssh") =>
    personWithItem(
      { db: server.db, crypto: server.vault },
      { workspaceId, userId, name, fields: { kind: "secret", genre, value } },
    );
  const apiKeyRef = item("boat", apiKey, "token");
  const keyRef = item("boat-ssh", clientPrivateKey, "ssh");
  const base = `/api/workspaces/${workspaceId}`;
  const account = vmAccountSchema.parse(
    await json(
      await server.browser.post(`${base}/vm-accounts`, {
        kind: "boat",
        name: "boat",
        apiKeyRef,
      }),
    ),
  );
  const created = projectSchema.parse(
    await json(
      await server.browser.post(`${base}/projects`, {
        name: "kumo-web",
        vm: { accountId: account.id, keyRef },
        source: { kind: "empty" },
        size: "small",
      }),
    ),
  );
  const at = `${base}/projects/${created.id}`;
  const post = (path: string) => server.browser.post(`${at}${path}`, {});
  return { created, at, post };
}

function machineOf(machineId: string) {
  return server.db
    .select()
    .from(machine)
    .where(eq(machine.id, machineId))
    .get();
}

function onlySandbox() {
  const [box] = [...fake.sandboxes.values()];
  if (!box) throw new Error("no sandbox");
  return box;
}

test("starting creates the VM, authorizes the key, installs chagent-node and starts the project", async () => {
  const { created, post } = await boatProject();

  const response = await post("/start");

  expect(response.status).toBe(200);
  expect(
    projectSchema.parse(
      ((await json(response)) as { project: unknown }).project,
    ).state,
  ).toBe("running");
  expect(fake.created).toEqual([
    expect.objectContaining({ type: "small", ttlSeconds: null }),
  ]);
  const box = onlySandbox();
  expect(box.ssh?.files.has("/home/dev/.chagent-node/token")).toBe(true);
  expect(machineOf(created.machineId)).toMatchObject({
    externalId: box.id,
    state: "online",
    username: "user",
    hostKeyFingerprint: box.fingerprints[0],
  });
  expect(tunnels).toContain(`ensure ${created.machineId}`);
  expect(requests.map((request) => request.type)).toContain("project.start");
});

test("stopping stops the VM; starting again resumes it and checks its new host key", async () => {
  const { created, post } = await boatProject();
  await post("/start");

  expect((await post("/stop")).status).toBe(200);
  const box = onlySandbox();
  expect(box.state).toBe("archived");
  expect(machineOf(created.machineId)?.spawnerTokenHash).toBeNull();
  expect(requests.map((request) => request.type)).toContain("project.stop");

  expect((await post("/start")).status).toBe(200);
  expect(fake.created).toHaveLength(1);
  expect(fake.calls).toContain(`POST /api/v1/sandboxes/${box.id}/resume`);
  expect(box.fingerprints).toHaveLength(2);
  expect(box.fingerprints[1]).not.toBe(box.fingerprints[0]);
  expect(machineOf(created.machineId)?.hostKeyFingerprint).toBe(
    box.fingerprints[1],
  );
});

test("a host key other than the one boat's API gives is refused, and the VM stopped", async () => {
  const { created, post } = await boatProject();
  fake.lie = true;

  const response = await post("/start");

  expect(response.status).toBe(409);
  expect(await json(response)).toMatchObject({ code: "SSH_HOST_CHANGED" });
  expect(onlySandbox().state).toBe("archived");
  expect(onlySandbox().ssh).toBeUndefined();
  const row = server.db
    .select()
    .from(project)
    .where(eq(project.id, created.id))
    .get();
  expect(row?.state).toBe("stopped");
});

test("deleting the project deletes its VM and its machine; the API key is never logged", async () => {
  const { created, at, post } = await boatProject();
  await post("/start");

  const response = await server.browser.get(at, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirm: "kumo-web" }),
  });

  expect(response.status).toBe(204);
  expect(fake.sandboxes.size).toBe(0);
  expect(machineOf(created.machineId)).toBeUndefined();
  expect(logs.length).toBeGreaterThan(0);
  expect(logs.join("")).not.toContain(apiKey);
});
