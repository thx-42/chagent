import type { Database } from "../db/database.ts";
import type { ItemCrypto } from "../safe/fields.ts";
import { humanItemFields, humanItemSecret } from "../safe/human-items.ts";

/**
 * A machine's private SSH key, from the vault item the administrator chose
 * (D-155): opened only now, for one connection, never kept nor logged.
 */
export function sshPrivateKey(
  deps: { db: Database; vault: ItemCrypto },
  input: { workspaceId: string; keyRef: string; userId: string },
): string {
  const fields = humanItemFields(
    { db: deps.db, crypto: deps.vault },
    { workspaceId: input.workspaceId, userId: input.userId },
    input.keyRef,
  );
  return humanItemSecret(fields);
}
