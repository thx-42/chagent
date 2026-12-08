import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  vmAccountSchema,
  vmMachineCreatedSchema,
  vmSizesSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { parse } from "yaml";
import { machine, workspace } from "../db/schema.ts";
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
import { personWithItem } from "../safe/testing-items.ts";
import { createSignedInApp } from "./testing.ts";

const apiKey = "secret-api-token-0123456789";
const clientKey = newEd25519Pair();

type Deps = MachineInstallDeps & { vm: NonNullable<MachineInstallDeps["vm"]> };
type Fake = { created: Record<string, unknown>[]; close(): Promise<void> };
type Boot = (body: Record<string, unknown>) => Promise<void>;

/** Each provider's fake, and what its API is expected to receive. */
const providers = [
  {
    kind: "hetzner" as const,
    region: "fsn1",
    size: "cpx22",
    sizes: ["cpx22", "cax21"],
    created: { server_type: "cpx22", location: "fsn1", image: "ubuntu-24.04" },
    externalId: "4201",
    async start(deps: Deps, onCreate: Boot): Promise<Fake> {
      const fake = await startFakeHetzner({ token: apiKey, onCreate });
      deps.vm.hetznerUrl = fake.url;
      return fake;
    },
  },
  {
    kind: "digitalocean" as const,
    region: "fra1",
    size: "s-2vcpu-4gb",
    sizes: ["s-2vcpu-4gb", "c-4"],
    created: { size: "s-2vcpu-4gb", region: "fra1", image: "ubuntu-24-04-x64" },
    externalId: "3164001",
    async start(deps: Deps, onCreate: Boot): Promise<Fake> {
      const fake = await startFakeDigitalocean({ token: apiKey, onCreate });
      deps.vm.digitaloceanUrl = fake.url;
      return fake;
    },
  },
];

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let fake: Fake | undefined;
let ssh: TestSshServer | undefined;
let bundleDir: string;
let deps: Deps;
let logs: string[];
let accountId: string;
let sshKeyRef: string;

/** The fake server "boots" with the host key chagent put in its cloud-init. */
async function bootFromCloudInit(body: Record<string, unknown>, other = false) {
  const document = parse(String(body.user_data));
  const hostKey = other
    ? newEd25519Pair()
    : {
        private: document.ssh_keys.ed25519_private,
        public: document.ssh_keys.ed25519_public,
      };
  ssh = await startTestSshServer({
    hostKey,
    clientKey,
    home: "/home/chagent",
  });
  deps.vm.sshPort = ssh.port;
}

function vaultItem(name: string, value: string): string {
  return personWithItem(
    { db: server.db, crypto: server.vault },
    {
      workspaceId: "ws",
      userId: instanceAdminId(server.db) ?? "",
      name,
      fields: { kind: "secret", genre: "ssh", value },
    },
  );
}

type Provider = (typeof providers)[number];

/** Starts the provider's fake, then adds an account at it. */
async function setUp(provider: Provider, otherHostKey: boolean) {
  fake = await provider.start(deps, (body) =>
    bootFromCloudInit(body, otherHostKey),
  );
  const apiKeyRef = vaultItem(provider.kind, apiKey);
  const created = await server.browser.post("/api/workspaces/ws/vm-accounts", {
    kind: provider.kind,
    name: "Compte perso",
    apiKeyRef,
    region: provider.region,
  });
  expect(created.status).toBe(201);
  accountId = vmAccountSchema.parse(await created.json()).id;
}

beforeEach(async () => {
  bundleDir = await mkdtemp(join(tmpdir(), "chagent-bundle-"));
  const bundlePath = join(bundleDir, "chagent-node.mjs");
  await writeFile(bundlePath, "console.log('chagent-node');\n");
  logs = [];
  const logger = pino({ level: "debug" }, { write: (line) => logs.push(line) });
  deps = { bundlePath, vm: { pollMs: 20, bootTimeoutMs: 3_000 } };
  server = await createSignedInApp({ machineInstall: deps, logger });
  deps.links = createMachineLinks({
    db: server.db,
    localToken: "local",
    logger,
  });
  deps.tunnels = { ensure: () => {} };
  server.db
    .insert(workspace)
    .values({
      id: "ws",
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
      createdAt: new Date(),
    })
    .run();
  sshKeyRef = vaultItem("deploy", clientKey.private);
});

afterEach(async () => {
  await server.cleanup();
  await fake?.close();
  fake = undefined;
  await ssh?.close();
  ssh = undefined;
  await rm(bundleDir, { recursive: true, force: true });
});

test.each(providers)(
  "sizes and prices come from the account's provider ($kind)",
  async (provider) => {
    await setUp(provider, false);

    const response = await server.browser.get(
      `/api/workspaces/ws/vm-accounts/${accountId}/sizes`,
    );

    expect(response.status).toBe(200);
    const { sizes } = vmSizesSchema.parse(await response.json());
    expect(sizes.map((size) => size.id)).toEqual(provider.sizes);
    const chosen = await server.browser.get(
      `/api/workspaces/ws/vm-accounts/${accountId}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ region: null, size: "x" }),
      },
    );
    expect(await chosen.json()).toMatchObject({ region: null, size: "x" });
  },
);

test.each(providers)(
  "a provider's server becomes an SSH machine whose fingerprint was known in advance ($kind)",
  async (provider) => {
    await setUp(provider, false);

    const response = await server.browser.post("/api/instance/machines/vm", {
      accountId,
      name: "Build perso",
      size: provider.size,
      keyRef: sshKeyRef,
    });

    expect(response.status).toBe(201);
    const result = vmMachineCreatedSchema.parse(await response.json());
    const done = result.steps.filter((step) => step.state === "done");
    expect(done.map((step) => `${step.key}:${step.state}`)).toEqual([
      "create:done",
      "boot:done",
      "system:done",
      "linger:done",
      "docker:done",
      "node:done",
      "upload:done",
      "service:done",
    ]);
    expect(result.machine).toMatchObject({
      kind: "ssh",
      host: "127.0.0.1",
      username: "chagent",
      state: "online",
      hostKeyFingerprint: ssh?.fingerprint,
      vmAccountId: accountId,
      vmKind: provider.kind,
    });
    expect(fake?.created[0]).toMatchObject(provider.created);
    const row = server.db
      .select()
      .from(machine)
      .where(eq(machine.id, result.machine.id))
      .get();
    expect(row).toMatchObject({
      vmAccountId: accountId,
      externalId: provider.externalId,
    });
    expect(ssh?.commands).toContain("cloud-init status --wait");
    expect(ssh?.files.has("/home/chagent/.chagent-node/token")).toBe(true);
    expect(logs.join("\n")).not.toContain(apiKey);
  },
);

test.each(providers)(
  "a server showing another host key is refused, and kept to be deleted ($kind)",
  async (provider) => {
    await setUp(provider, true);

    const response = await server.browser.post("/api/instance/machines/vm", {
      accountId,
      name: "Build",
      size: provider.size,
      keyRef: sshKeyRef,
    });

    expect(response.status).toBe(201);
    const result = vmMachineCreatedSchema.parse(await response.json());
    expect(result.steps.at(-1)).toMatchObject({ key: "boot", state: "failed" });
    expect(result.machine.state).toBe("offline");
    expect(ssh?.commands).toEqual([]);
    expect(logs.join("\n")).toContain("did not boot");
    expect(logs.join("\n")).not.toContain(apiKey);
  },
);

test.each(providers)(
  "an account in use cannot be deleted; an unused one can ($kind)",
  async (provider) => {
    await setUp(provider, false);
    await server.browser.post("/api/instance/machines/vm", {
      accountId,
      name: "Build",
      size: provider.size,
      keyRef: sshKeyRef,
    });

    const refused = await server.browser.get(
      `/api/workspaces/ws/vm-accounts/${accountId}`,
      { method: "DELETE" },
    );
    server.db.delete(machine).where(eq(machine.vmAccountId, accountId)).run();
    const deleted = await server.browser.get(
      `/api/workspaces/ws/vm-accounts/${accountId}`,
      { method: "DELETE" },
    );

    expect(await refused.json()).toMatchObject({ code: "VM_ACCOUNT_IN_USE" });
    expect(deleted.status).toBe(204);
  },
);
