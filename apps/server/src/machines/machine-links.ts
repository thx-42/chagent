import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ComputerState, GitCredentialAsk } from "@chagent/shared";
import { eq, isNotNull } from "drizzle-orm";
import type { Logger } from "pino";
import { createSpawnerLink, type SpawnerLink } from "../computers/link.ts";
import type { Database } from "../db/database.ts";
import { machine } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { localMachineId } from "./local-machine.ts";

/** What a spawner reports about its computers when it connects. */
export type MachineStates = { computerId: string; state: ComputerState }[];

export type MachineLinks = {
  /** The link of a machine; created when first asked for. */
  of(machineId: string): SpawnerLink;
  /** Which machine a spawner's token belongs to, or undefined. */
  machineOfToken(token: string): string | undefined;
  /** A fresh token for a machine: stored hashed, returned once in clear. */
  issueToken(machineId: string): string;
};

export function createMachineLinks(input: {
  db: Database;
  localToken: string;
  logger: Logger;
  onStates?(machineId: string, states: MachineStates): void;
  /** Git in a project's container asks for a credential (D-154). */
  onGitAsk?(machineId: string, ask: GitCredentialAsk): void;
  /** A machine's spawner just connected. */
  onConnect?(machineId: string): void;
}): MachineLinks {
  const links = new Map<string, SpawnerLink>();
  const localHash = hashOf(input.localToken);

  function of(machineId: string): SpawnerLink {
    const found = links.get(machineId);
    if (found) return found;
    const link = createSpawnerLink({
      logger: input.logger,
      onStates: (states) => input.onStates?.(machineId, states),
      onGitAsk: (ask) => input.onGitAsk?.(machineId, ask),
      onConnect: () => input.onConnect?.(machineId),
    });
    links.set(machineId, link);
    return link;
  }

  function machineOfToken(token: string): string | undefined {
    const digest = hashOf(token);
    if (timingSafeEqual(digest, localHash)) return localMachineId;
    const rows = input.db
      .select({ id: machine.id, hash: machine.spawnerTokenHash })
      .from(machine)
      .where(isNotNull(machine.spawnerTokenHash))
      .all();
    for (const row of rows) {
      if (row.hash === null) continue;
      const stored = Buffer.from(row.hash, "hex");
      if (stored.length === digest.length && timingSafeEqual(stored, digest)) {
        return row.id;
      }
    }
    return undefined;
  }

  function issueToken(machineId: string): string {
    const token = randomBytes(32).toString("base64");
    const updated = input.db
      .update(machine)
      .set({ spawnerTokenHash: hashOf(token).toString("hex") })
      .where(eq(machine.id, machineId))
      .run();
    if (updated.changes === 0) {
      throw new AppError("NOT_FOUND", "api:errors.notFound");
    }
    return token;
  }

  return { of, machineOfToken, issueToken };
}

function hashOf(token: string): Buffer {
  return createHash("sha256").update(token, "utf8").digest();
}
