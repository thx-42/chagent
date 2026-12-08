import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type MachineDescription,
  projectSchema,
  type SpawnerResult,
  vmAccountSchema,
  vmMachineCreatedSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { parse } from "yaml";
import type { SpawnerLink } from "../computers/link.ts";
import { machine, vmRun } from "../db/schema.ts";
import { instanceAdminId } from "../machines/admin.ts";
import type { MachineInstallDeps } from "../machines/install-on-machine.ts";
import { createMachineLinks } from "../machines/machine-links.ts";
import { newEd25519Pair } from "../machines/ssh-keys.ts";
import {
  startTestSshServer,
  type TestSshServer,
} from "../machines/ssh-testing.ts";
import { startFakeDigitalocean } from "../machines/vm/digitalocean-testing.ts";
import { startFakeHetzner } from "../machines/vm/hetzner-testing.ts";
import { sleepIdleMachines } from "../machines/vm/vm-sleep.ts";
import { personWithItem } from "../safe/testing-items.ts";
import { createSignedInApp } from "./testing.ts";

const apiKey = "secret-api-token-0123456789";
const clientKey = newEd25519Pair();
const gibibyte = 1024 ** 3;
const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 4,
  memoryBytes: 16 * gibibyte,
  diskBytes: 80 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: false,
  lanIsolated: true,
};

type Deps = MachineInstallDeps & { vm: NonNullable<MachineInstallDeps["vm"]> };
type Fake = {
  created: Record<string, unknown>[];
  calls: { method: string; path: string }[];
  close(): Promise<void>;
};
type Boot = (body: Record<string, unknown>) => Promise<void>;

const providers = [
  {
    kind: "hetzner" as const,
    size: "cpx22",
    region: "fsn1",
    imageDeleted: (imageId: string) => `DELETE /v1/images/${imageId}`,
    async start(deps: Deps, onCreate: Boot): Promise<Fake> {
      const fake = await startFakeHetzner({ token: apiKey, onCreate });
      deps.vm.hetznerUrl = fake.url;
      return fake;
    },
  },
  {
    kind: "digitalocean" as const,
    size: "s-2vcpu-4gb",
    region: "fra1",
    imageDeleted: (imageId: string) => `DELETE /v2/snapshots/${imageId}`,
    async start(deps: Deps, onCreate: Boot): Promise<Fake> {
      const fake = await startFakeDigitalocean({ token: apiKey, onCreate });
      deps.vm.digitaloceanUrl = fake.url;
      return fake;
    },
  },
];

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let fake: Fake | undefined;
let booted: TestSshServer[];
let bundleDir: string;
let deps: Deps;
let asked: string[];

/** chagent-node, connected back once installed: it answers. */
const link = {
  connected: () => true,
  async request(request: { type: string }) {
    asked.push(request.type);
    const result =
      request.type === "machine.describe"
        ? description
        : request.type === "machine.usage"
          ? { cpuPercent: 1, memoryUsedBytes: gibibyte, diskUsedBytes: 0 }
          : { state: "running" };
    return result as SpawnerResult<"machine.describe">;
  },
};

/** Each server "boots" with the host key its cloud-init carries, as a real one would. */
async function bootFromCloudInit(body: Record<string, unknown>) {
  const document = parse(String(body.user_data));
  const ssh = await startTestSshServer({
    hostKey: {
      private: document.ssh_keys.ed25519_private,
      public: document.ssh_keys.ed25519_public,
    },
    clientKey,
    home: "/home/chagent",
  });
  booted.push(ssh);
  deps.vm.sshPort = ssh.port;
}

beforeEach(async () => {
  bundleDir = await mkdtemp(join(tmpdir(), "chagent-bundle-"));
  const bundlePath = join(bundleDir, "chagent-node.mjs");
  await writeFile(bundlePath, "console.log('chagent-node');\n");
  booted = [];
  asked = [];
  deps = { bundlePath, vm: { pollMs: 10, bootTimeoutMs: 3_000 } };
  server = await createSignedInApp({
    links: { of: () => link as unknown as SpawnerLink },
    machineInstall: deps,
    logger: pino({ level: "silent" }),
  });
  deps.links = createMachineLinks({
    db: server.db,
    localToken: "local",
    logger: pino({ level: "silent" }),
  });
  deps.tunnels = { ensure: () => {}, forget: async () => {} };
});

afterEach(async () => {
  await server.cleanup();
  await fake?.close();
  fake = undefined;
  await Promise.all(booted.map((ssh) => ssh.close()));
  await rm(bundleDir, { recursive: true, force: true });
});

async function json(response: Response) {
  return (await response.json()) as unknown;
}

/** A workspace, an account at the provider, a server made from it and a project on it. */
async function serverWithProject(provider: (typeof providers)[number]) {
  fake = await provider.start(deps, bootFromCloudInit);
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
  const item = (name: string, value: string) =>
    personWithItem(
      { db: server.db, crypto: server.vault },
      {
        workspaceId,
        userId: instanceAdminId(server.db) ?? "",
        name,
        fields: { kind: "secret", genre: "ssh", value },
      },
    );
  const base = `/api/workspaces/${workspaceId}`;
  const account = vmAccountSchema.parse(
    await json(
      await server.browser.post(`${base}/vm-accounts`, {
        kind: provider.kind,
        name: "Compte",
        apiKeyRef: item("api", apiKey),
        region: provider.region,
        sleepAfterHours: 2,
      }),
    ),
  );
  const created = vmMachineCreatedSchema.parse(
    await json(
      await server.browser.post("/api/instance/machines/vm", {
        accountId: account.id,
        name: "Build",
        size: provider.size,
        keyRef: item("deploy", clientKey.private),
      }),
    ),
  );
  const made = projectSchema.parse(
    await json(
      await server.browser.post(`${base}/projects`, {
        name: "kumo-web",
        machineId: created.machine.id,
        source: { kind: "empty" },
        size: "small",
      }),
    ),
  );
  return { machineId: created.machine.id, at: `${base}/projects/${made.id}` };
}

function machineRow(machineId: string) {
  return server.db
    .select()
    .from(machine)
    .where(eq(machine.id, machineId))
    .get();
}

const sleepDeps = () => ({ db: server.db, vault: server.vault, install: deps });
const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);

test.each(providers)(
  "a server with no started project sleeps after its delay: image kept, server deleted ($kind)",
  async (provider) => {
    const { machineId } = await serverWithProject(provider);

    expect(await sleepIdleMachines(sleepDeps(), later(1))).toEqual([]);
    expect(await sleepIdleMachines(sleepDeps(), later(3))).toEqual([machineId]);

    const row = machineRow(machineId);
    expect(row).toMatchObject({ state: "asleep", externalId: null });
    expect(row?.imageId).toEqual(expect.any(String));
    const calls = fake?.calls.map((call) => `${call.method} ${call.path}`);
    expect(calls?.some((call) => call.startsWith("DELETE"))).toBe(true);
    const runs = server.db
      .select()
      .from(vmRun)
      .where(eq(vmRun.machineId, machineId))
      .all();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.endedAt).not.toBeNull();
    expect(runs[0]?.hourlyPrice).toBeGreaterThan(0);
  },
);

test.each(providers)(
  "starting a project wakes its asleep server with the same host key, then deletes the image ($kind)",
  async (provider) => {
    const { machineId, at } = await serverWithProject(provider);
    const fingerprint = machineRow(machineId)?.hostKeyFingerprint;
    await sleepIdleMachines(sleepDeps(), later(3));
    const imageId = machineRow(machineId)?.imageId ?? "";

    const response = await server.browser.post(`${at}/start`, {});

    expect(response.status).toBe(200);
    const started = projectSchema.parse(
      ((await json(response)) as { project: unknown }).project,
    );
    expect(started.state).toBe("running");
    expect(fake?.created).toHaveLength(2);
    expect(String(fake?.created[1]?.image)).toBe(imageId);
    expect(booted[1]?.fingerprint).toBe(fingerprint);
    expect(booted[1]?.commands).toContain("cloud-init status --wait");
    expect(machineRow(machineId)).toMatchObject({
      state: "online",
      imageId: null,
      hostKeyFingerprint: fingerprint,
    });
    const calls = fake?.calls.map((call) => `${call.method} ${call.path}`);
    expect(calls).toContain(provider.imageDeleted(imageId));
    expect(asked).toContain("project.start");
  },
);
