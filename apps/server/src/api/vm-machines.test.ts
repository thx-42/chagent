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
import { utils } from "ssh2";
import { afterEach, beforeEach, expect, test } from "vitest";
import { parse } from "yaml";
import { machine, workspace } from "../db/schema.ts";
import { instanceAdminId } from "../machines/admin.ts";
import type { MachineInstallDeps } from "../machines/install-on-machine.ts";
import { createMachineLinks } from "../machines/machine-links.ts";
import {
  startTestSshServer,
  type TestSshServer,
} from "../machines/ssh-testing.ts";
import {
  type FakeHetzner,
  startFakeHetzner,
} from "../machines/vm/hetzner-testing.ts";
import { personWithItem } from "../safe/testing-items.ts";
import { createSignedInApp } from "./testing.ts";

const apiKey = "hz-secret-api-token-0123456789";
const clientKey = utils.generateKeyPairSync("ed25519");
let server: Awaited<ReturnType<typeof createSignedInApp>>;
let hetzner: FakeHetzner;
let ssh: TestSshServer | undefined;
let bundleDir: string;
let deps: MachineInstallDeps & { vm: NonNullable<MachineInstallDeps["vm"]> };
let logs: string[];
let accountId: string;
let sshKeyRef: string;

/** The fake server "boots" with the host key chagent put in its cloud-init. */
async function bootFromCloudInit(body: Record<string, unknown>, other = false) {
  const document = parse(String(body.user_data));
  const hostKey = other
    ? utils.generateKeyPairSync("ed25519")
    : {
        private: document.ssh_keys.ed25519_private,
        public: document.ssh_keys.ed25519_public,
      };
  ssh = await startTestSshServer({ hostKey, clientKey, home: "/home/chagent" });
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

async function setUp(otherHostKey: boolean) {
  hetzner = await startFakeHetzner({
    token: apiKey,
    onCreate: (body) => bootFromCloudInit(body, otherHostKey),
  });
  deps.vm.hetznerUrl = hetzner.url;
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
  const apiKeyRef = vaultItem("hetzner", apiKey);
  sshKeyRef = vaultItem("deploy", clientKey.private);
  const created = await server.browser.post("/api/workspaces/ws/vm-accounts", {
    kind: "hetzner",
    name: "Hetzner perso",
    apiKeyRef,
    region: "fsn1",
  });
  expect(created.status).toBe(201);
  accountId = vmAccountSchema.parse(await created.json()).id;
});

afterEach(async () => {
  await server.cleanup();
  await hetzner.close();
  await ssh?.close();
  ssh = undefined;
  await rm(bundleDir, { recursive: true, force: true });
});

test("sizes and prices come from the account's provider", async () => {
  await setUp(false);

  const response = await server.browser.get(
    `/api/workspaces/ws/vm-accounts/${accountId}/sizes`,
  );

  expect(response.status).toBe(200);
  const { sizes } = vmSizesSchema.parse(await response.json());
  expect(sizes.map((size) => size.id)).toEqual(["cpx22", "cax21"]);
});

test("a Hetzner server becomes an SSH machine whose fingerprint was known in advance", async () => {
  await setUp(false);

  const response = await server.browser.post("/api/instance/machines/vm", {
    accountId,
    name: "Build Hetzner",
    size: "cpx22",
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
  });
  expect(hetzner.created[0]).toMatchObject({
    server_type: "cpx22",
    location: "fsn1",
    image: "ubuntu-24.04",
  });
  const row = server.db
    .select()
    .from(machine)
    .where(eq(machine.id, result.machine.id))
    .get();
  expect(row).toMatchObject({ vmAccountId: accountId, externalId: "4201" });
  expect(ssh?.commands).toContain("cloud-init status --wait");
  expect(ssh?.files.has("/home/chagent/.chagent-node/token")).toBe(true);
  expect(logs.join("\n")).not.toContain(apiKey);
});

test("a server showing another host key is refused, and kept to be deleted", async () => {
  await setUp(true);

  const response = await server.browser.post("/api/instance/machines/vm", {
    accountId,
    name: "Build",
    size: "cpx22",
    keyRef: sshKeyRef,
  });

  expect(response.status).toBe(201);
  const result = vmMachineCreatedSchema.parse(await response.json());
  expect(result.steps.at(-1)).toMatchObject({ key: "boot", state: "failed" });
  expect(result.machine.state).toBe("offline");
  expect(ssh?.commands).toEqual([]);
  expect(logs.join("\n")).toContain("did not boot");
  expect(logs.join("\n")).not.toContain(apiKey);
});

test("an account in use cannot be deleted; an unused one can", async () => {
  await setUp(false);
  await server.browser.post("/api/instance/machines/vm", {
    accountId,
    name: "Build",
    size: "cpx22",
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
});
