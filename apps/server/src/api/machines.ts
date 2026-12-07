import { readFile } from "node:fs/promises";
import {
  type InstallResult,
  type InstallStep,
  installResultSchema,
  type Machine,
  machinesSchema,
  z,
} from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { machine } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { isInstanceAdmin } from "../machines/admin.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import {
  type MachineTunnels,
  nodeTunnelPort,
} from "../machines/machine-tunnels.ts";
import { installChagentNode } from "../machines/ssh-install.ts";
import { sshPrivateKey } from "../machines/ssh-key.ts";
import {
  openSsh,
  probeSsh,
  type SshProbe,
  type SshTarget,
} from "../machines/ssh-probe.ts";
import type { createVault } from "../vault/vault.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type MachineRow = typeof machine.$inferSelect;

/** What installing chagent-node on an SSH machine needs; absent means offline. */
export type MachineInstallDeps = {
  links?: Pick<MachineLinks, "issueToken">;
  tunnels?: Pick<MachineTunnels, "ensure">;
  /** The chagent-node bundle uploaded to the machine. */
  bundlePath?: string;
};

const sshTargetFields = {
  workspaceId: z.string().min(1),
  /** A host name or an IP address. */
  host: z.string().trim().min(1).max(253),
  port: z.number().int().min(1).max(65_535).default(22),
  username: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z_][a-z0-9_-]*$/),
  keyRef: z.string().regex(/^\{\{vault:[a-z0-9][a-z0-9_-]{0,63}\}\}$/),
};

const sshProbeSchema = z.strictObject(sshTargetFields);

const createSshMachineSchema = z.strictObject({
  ...sshTargetFields,
  name: z.string().trim().min(1).max(100),
  /** The fingerprint the human confirmed after the probe. */
  fingerprint: z.string().regex(/^SHA256:[A-Za-z0-9+/]{43}$/),
});

function toMachine(row: MachineRow): Machine {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    state: row.state,
    description: row.description,
    usage: row.usage,
    host: row.host,
    port: row.port,
    username: row.username,
    hostKeyFingerprint: row.hostKeyFingerprint,
    workspaceId: row.workspaceId,
    reservedMemoryBytes: row.reservedMemoryBytes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function requireAdmin(db: Database, userId: string): void {
  if (!isInstanceAdmin(db, userId)) {
    throw new AppError("INSTANCE_ADMIN_ONLY", "machines:errors.adminOnly");
  }
}

/** The key is resolved from the workspace's vault only now, for this connection. */
function targetOf(
  deps: { db: Database; vault: ReturnType<typeof createVault> },
  input: z.infer<typeof sshProbeSchema>,
  userId: string,
): SshTarget {
  return {
    host: input.host,
    port: input.port,
    username: input.username,
    privateKey: sshPrivateKey(deps, { ...input, userId }),
  };
}

function saveSshMachine(
  db: Database,
  input: z.infer<typeof createSshMachineSchema>,
  probe: SshProbe,
): Machine {
  const now = new Date();
  const row = db
    .insert(machine)
    .values({
      id: newId(),
      name: input.name,
      kind: "ssh",
      state: probe.docker ? "online" : "offline",
      host: input.host,
      port: input.port,
      username: input.username,
      keyRef: input.keyRef,
      hostKeyFingerprint: probe.fingerprint,
      workspaceId: input.workspaceId,
      updatedAt: now,
      createdAt: now,
    })
    .returning()
    .get();
  return toMachine(row);
}

/** Reads chagent-node's bundle; a missing file tells the operator how to build it. */
async function readBundle(path: string): Promise<Buffer> {
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as { code?: string }).code === "ENOENT") {
      throw new AppError(
        "NODE_BUNDLE_MISSING",
        "machines:errors.bundleMissing",
        { cause: error },
      );
    }
    throw error;
  }
}

/** Uploads chagent-node, issues its token, then asks for the reverse tunnel; a failed step ends the report. */
async function installOnMachine(input: {
  db: Database;
  vault: ReturnType<typeof createVault>;
  logger?: Logger | undefined;
  install: MachineInstallDeps;
  machineId: string;
  /** The administrator who clicked Install: the key is theirs to open. */
  userId: string;
}): Promise<InstallResult> {
  const row = input.db
    .select({
      host: machine.host,
      port: machine.port,
      username: machine.username,
      keyRef: machine.keyRef,
      workspaceId: machine.workspaceId,
      fingerprint: machine.hostKeyFingerprint,
    })
    .from(machine)
    .where(and(eq(machine.id, input.machineId), eq(machine.kind, "ssh")))
    .get();
  if (!row) {
    throw new AppError("MACHINE_NOT_FOUND", "projects:errors.noMachine");
  }
  const { links, tunnels, bundlePath } = input.install;
  if (
    !links ||
    !tunnels ||
    !bundlePath ||
    !row.host ||
    row.port === null ||
    !row.username ||
    !row.keyRef ||
    !row.workspaceId ||
    !row.fingerprint
  ) {
    throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
  }
  const bundle = await readBundle(bundlePath);
  const target: SshTarget = {
    host: row.host,
    port: row.port,
    username: row.username,
    privateKey: sshPrivateKey(input, {
      workspaceId: row.workspaceId,
      keyRef: row.keyRef,
      userId: input.userId,
    }),
  };
  const { client } = await openSsh(target, {
    expectFingerprint: row.fingerprint,
    ...(input.logger && { logger: input.logger }),
  });
  const steps: InstallStep[] = [];
  try {
    const token = links.issueToken(input.machineId);
    await installChagentNode(
      client,
      { bundle, token, serverPort: nodeTunnelPort },
      (step) => steps.push(step),
    );
  } catch (error) {
    // A failed step is part of the report, with its detail (a command to run, say).
    if (!(error instanceof AppError && error.code === "SSH_INSTALL_FAILED")) {
      throw error;
    }
    input.logger?.warn(
      { err: error, machineId: input.machineId },
      "chagent-node installation stopped at a step",
    );
    return { steps };
  } finally {
    client.end();
  }
  tunnels.ensure(input.machineId);
  return { steps };
}

/** Instance administration: every machine of this chagent (D-136). */
export function machineRoutes(
  db: Database,
  vault: ReturnType<typeof createVault>,
  logger?: Logger,
  install?: MachineInstallDeps,
) {
  return new Hono<SessionEnv>()
    .get("/instance/machines", (context) => {
      requireAdmin(db, context.var.userId);
      const rows = db.select().from(machine).orderBy(machine.createdAt).all();
      return context.json(
        machinesSchema.parse({ machines: rows.map(toMachine) }),
      );
    })
    .post(
      "/instance/machines/ssh/probe",
      jsonBody(sshProbeSchema),
      async (context) => {
        requireAdmin(db, context.var.userId);
        const input = context.req.valid("json");
        return context.json(
          await probeSsh(targetOf({ db, vault }, input, context.var.userId), {
            ...(logger && { logger }),
          }),
        );
      },
    )
    .post(
      "/instance/machines/ssh",
      jsonBody(createSshMachineSchema),
      async (context) => {
        requireAdmin(db, context.var.userId);
        const input = context.req.valid("json");
        const probe = await probeSsh(
          targetOf({ db, vault }, input, context.var.userId),
          {
            expectFingerprint: input.fingerprint,
            ...(logger && { logger }),
          },
        );
        return context.json({ machine: saveSshMachine(db, input, probe) }, 201);
      },
    )
    .post("/instance/machines/:machineId/install", async (context) => {
      requireAdmin(db, context.var.userId);
      const result = await installOnMachine({
        db,
        vault,
        logger,
        install: install ?? {},
        machineId: context.req.param("machineId"),
        userId: context.var.userId,
      });
      return context.json(installResultSchema.parse(result));
    });
}
