import { randomBytes } from "node:crypto";
import type { CreateVmMachine, VmMachineStep } from "@chagent/shared";
import type { Logger } from "pino";
import ssh2 from "ssh2";
import type { Database } from "../../db/database.ts";
import { newId } from "../../db/id.ts";
import { machine } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import type { createVault } from "../../vault/vault.ts";
import {
  installOnMachine,
  type MachineInstallDeps,
} from "../install-on-machine.ts";
import { sshPrivateKey } from "../ssh-key.ts";
import { newEd25519Pair } from "../ssh-keys.ts";
import { fingerprintOf } from "../ssh-probe.ts";
import { findVmAccount, providerOf, type VmAccountRow } from "./accounts.ts";
import { cloudInit, vmUsername } from "./cloud-init.ts";
import type { VmProvider } from "./provider.ts";
import { BootFailure, waitForBoot } from "./vm-boot.ts";

type Deps = {
  db: Database;
  vault: ReturnType<typeof createVault>;
  logger?: Logger | undefined;
  install: MachineInstallDeps;
};

// `utils` is not seen as a named export when Node loads ssh2 (CommonJS).
const { utils } = ssh2;

type HostKey = { private: string; public: string; fingerprint: string };

/** The OpenSSH public line of a private key, to authorize it on the server. */
export function publicLineOf(privateKey: string): string {
  const parsed = utils.parseKey(privateKey);
  const key = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!key || key instanceof Error) {
    throw new AppError("SSH_UNREACHABLE", "machines:errors.unreachable", {
      cause: key,
    });
  }
  return `${key.type} ${key.getPublicSSH().toString("base64")} chagent`;
}

/** A host key generated here: its fingerprint is known before the server exists (D-149). */
function newHostKey(): HostKey {
  const pair = newEd25519Pair();
  const blob = Buffer.from(pair.public.split(/\s+/)[1] ?? "", "base64");
  return { ...pair, fingerprint: fingerprintOf(blob) };
}

/** A provider's server name (RFC 1123): the machine's name, made unique. */
export function hostnameOf(name: string): string {
  const slug = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `chagent-${slug || "machine"}-${randomBytes(3).toString("hex")}`;
}

function saveMachine(
  db: Database,
  input: { request: CreateVmMachine; account: VmAccountRow; port: number },
  server: { externalId: string; host: string | null; fingerprint: string },
): string {
  const now = new Date();
  const id = newId();
  db.insert(machine)
    .values({
      id,
      name: input.request.name,
      kind: "ssh",
      state: "offline",
      host: server.host,
      port: input.port,
      username: vmUsername,
      keyRef: input.request.keyRef,
      hostKeyFingerprint: server.fingerprint,
      workspaceId: input.account.workspaceId,
      vmAccountId: input.account.id,
      externalId: server.externalId,
      updatedAt: now,
      createdAt: now,
    })
    .run();
  return id;
}

/** Waits for the server; a failure becomes the step's detail, the machine is kept. */
async function bootStep(
  deps: Deps,
  machineId: string,
  wait: Parameters<typeof waitForBoot>[2],
): Promise<VmMachineStep> {
  try {
    await waitForBoot(deps.db, machineId, wait);
    return { key: "boot", state: "done" };
  } catch (error) {
    if (!(error instanceof BootFailure || error instanceof AppError)) {
      throw error;
    }
    deps.logger?.warn(
      { err: error, machineId },
      "A provider's new server did not boot",
    );
    return { key: "boot", state: "failed", detail: error.message };
  }
}

/**
 * Creates a server at the account's provider, with chagent's user, key and
 * host key, then keeps it as an SSH machine and installs chagent-node
 * (D-149). Steps are reported like the installation's.
 */
export async function createVmMachine(
  deps: Deps,
  request: CreateVmMachine,
  userId: string,
): Promise<{ machineId: string; steps: VmMachineStep[] }> {
  const options = deps.install.vm ?? {};
  const account = findVmAccount(deps.db, request.accountId);
  const provider: VmProvider = providerOf(
    { ...deps, options },
    account,
    userId,
  );
  const privateKey = sshPrivateKey(deps, {
    workspaceId: account.workspaceId,
    keyRef: request.keyRef,
    userId,
  });
  const sshPublicKey = publicLineOf(privateKey);
  const hostKey = newHostKey();
  const created = await provider.create({
    name: hostnameOf(request.name),
    size: request.size,
    region: request.region ?? account.region ?? undefined,
    sshPublicKey,
    hostKey: hostKey.public,
    userData: cloudInit({ sshPublicKey, hostKey }),
  });
  const port = options.sshPort ?? 22;
  const machineId = saveMachine(
    deps.db,
    { request, account, port },
    { ...created, fingerprint: hostKey.fingerprint },
  );
  const steps: VmMachineStep[] = [{ key: "create", state: "done" }];
  const boot = await bootStep(deps, machineId, {
    provider,
    externalId: created.externalId,
    target: { port, username: vmUsername, privateKey },
    fingerprint: hostKey.fingerprint,
    pollMs: options.pollMs ?? 5_000,
    deadline: Date.now() + (options.bootTimeoutMs ?? 15 * 60_000),
    logger: deps.logger,
  });
  steps.push(boot);
  if (boot.state === "failed") return { machineId, steps };
  const installed = await installOnMachine({ ...deps, machineId, userId });
  return { machineId, steps: [...steps, ...installed.steps] };
}
