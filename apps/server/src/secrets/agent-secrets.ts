import type { AgentSecretView, SaveAgentSecret } from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { agentSecret } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { formatVaultRef } from "../vault/refs.ts";
import type { createVault } from "../vault/vault.ts";

type Vault = ReturnType<typeof createVault>;
type Row = typeof agentSecret.$inferSelect;

/**
 * The vault keeps the value under a name of its own: an agent's
 * `{{vault:name}}` can only ever reach a login kept for the agents, never a
 * key or a token of chagent itself (D-096).
 */
const vaultNameOf = (name: string) => `agent-${name}`;

export function agentSecretView(row: Row): AgentSecretView {
  return {
    name: row.name,
    description: row.description,
    sites: row.sites,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function agentSecretRows(db: Database, workspaceId: string): Row[] {
  return db
    .select()
    .from(agentSecret)
    .where(eq(agentSecret.workspaceId, workspaceId))
    .orderBy(asc(agentSecret.name))
    .all();
}

export function agentSecretIn(
  db: Database,
  workspaceId: string,
  name: string,
): Row | undefined {
  return db
    .select()
    .from(agentSecret)
    .where(
      and(eq(agentSecret.workspaceId, workspaceId), eq(agentSecret.name, name)),
    )
    .get();
}

/** Creates or changes a login; a new one needs its value. */
export function saveAgentSecret(
  deps: { db: Database; vault: Vault },
  where: { workspaceId: string; memberId: string; name: string },
  input: SaveAgentSecret,
): Row {
  const { db, vault } = deps;
  const known = agentSecretIn(db, where.workspaceId, where.name);
  if (!known && input.value === undefined) {
    throw new AppError(
      "SECRET_VALUE_REQUIRED",
      "api:errors.secretValueRequired",
    );
  }
  const vaultName = vaultNameOf(where.name);
  if (input.value !== undefined)
    vault.set(where.workspaceId, vaultName, input.value);
  const fields = {
    description: input.description,
    sites: input.sites,
    updatedAt: new Date(),
  };
  if (known) {
    db.update(agentSecret)
      .set(fields)
      .where(eq(agentSecret.id, known.id))
      .run();
    return { ...known, ...fields };
  }
  const row: Row = {
    id: newId(),
    workspaceId: where.workspaceId,
    name: where.name,
    vaultName,
    createdByMemberId: where.memberId,
    ...fields,
  };
  db.insert(agentSecret).values(row).run();
  return row;
}

export function deleteAgentSecret(
  deps: { db: Database; vault: Vault },
  workspaceId: string,
  name: string,
): void {
  const row = agentSecretIn(deps.db, workspaceId, name);
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  deps.db.delete(agentSecret).where(eq(agentSecret.id, row.id)).run();
  deps.vault.remove(workspaceId, row.vaultName);
}

/** The value of a login, at the moment of the call that needs it. */
export function agentSecretValue(
  deps: { db: Database; vault: Vault },
  workspaceId: string,
  name: string,
): string {
  const row = agentSecretIn(deps.db, workspaceId, name);
  if (!row)
    throw new AppError(
      "SECRET_NOT_FOUND",
      "common:errors.vault.secretNotFound",
    );
  return deps.vault.resolve(workspaceId, formatVaultRef(row.vaultName));
}
