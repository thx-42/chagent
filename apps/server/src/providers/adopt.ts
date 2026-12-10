import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { agent, provider, workspace } from "../db/schema.ts";
import { parseVaultRef } from "../vault/refs.ts";
import type { createVault } from "../vault/vault.ts";

type Vault = ReturnType<typeof createVault>;

/**
 * The first run sets providers up before any workspace exists, in the person's
 * own space; they follow into the workspace created next. Moved, not copied: a
 * subscription's rotating login cannot live twice. Once an agent calls the
 * space home, they stay there (D-209).
 */
export function moveSpaceProviders(
  db: Database,
  vault: Vault,
  userId: string,
  workspaceId: string,
): void {
  db.transaction((tx) => {
    const space = tx
      .select({ id: workspace.id })
      .from(workspace)
      .where(eq(workspace.ownerUserId, userId))
      .get();
    if (!space) return;
    const settled = tx
      .select({ id: agent.id })
      .from(agent)
      .where(eq(agent.workspaceId, space.id))
      .get();
    if (settled) return;
    const rows = tx
      .select()
      .from(provider)
      .where(eq(provider.workspaceId, space.id))
      .all();
    for (const row of rows) {
      if (row.apiKeyRef) {
        const name = parseVaultRef(row.apiKeyRef);
        const value = vault.resolve(space.id, row.apiKeyRef);
        vault.set(workspaceId, name, value);
        vault.remove(space.id, name);
      }
      tx.update(provider)
        .set({ workspaceId })
        .where(eq(provider.id, row.id))
        .run();
    }
  });
}
