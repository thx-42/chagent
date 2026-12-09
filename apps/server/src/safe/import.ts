import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { agentSecret, safeItem } from "../db/schema.ts";
import { formatVaultRef } from "../vault/refs.ts";
import type { createVault } from "../vault/vault.ts";
import { sealFields } from "./fields.ts";
import { ensureWorkspaceSafe } from "./safes.ts";

type Vault = ReturnType<typeof createVault>;

/**
 * The logins kept for the agents before the vault space (D-096) move into
 * the workspace's shared vault, usable by every agent as they were. Runs at
 * each start; a moved login leaves its old table.
 */
export function importAgentSecrets(db: Database, vault: Vault): number {
  const rows = db.select().from(agentSecret).all();
  for (const row of rows) {
    const taken = db
      .select({ id: safeItem.id })
      .from(safeItem)
      .where(
        and(
          eq(safeItem.workspaceId, row.workspaceId),
          eq(safeItem.name, row.name),
        ),
      )
      .get();
    // A name already used stays where it was rather than be lost.
    if (taken) continue;

    const password = vault.resolve(
      row.workspaceId,
      formatVaultRef(row.vaultName),
    );
    const place = { id: newId(), workspaceId: row.workspaceId };
    const fields = { kind: "login" as const, username: "", password, totp: "" };
    db.insert(safeItem)
      .values({
        ...place,
        safeId: ensureWorkspaceSafe(db, row.workspaceId),
        kind: "login",
        name: row.name,
        description: row.description,
        subtitle: "",
        sites: row.sites,
        allAgents: true,
        agentIds: [],
        createdByAgentId: null,
        ...sealFields(vault, place, fields),
        createdAt: row.updatedAt,
        updatedAt: row.updatedAt,
      })
      .run();
    db.delete(agentSecret).where(eq(agentSecret.id, row.id)).run();
    vault.remove(row.workspaceId, row.vaultName);
  }
  return rows.length;
}
