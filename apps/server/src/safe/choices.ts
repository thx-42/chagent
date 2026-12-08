import type { SafeChoices } from "@chagent/shared";
import type { Database } from "../db/database.ts";
import { type ItemCrypto, openFields } from "./fields.ts";
import { itemsIn } from "./items.ts";
import { visibleSafes } from "./safes.ts";

type Who = { workspaceId: string; userId: string; memberId: string };

/**
 * The items a human may use for chagent itself (D-155): those of the vaults
 * they have a role in, as `humanItemFields` allows. Names and kinds only; a
 * secret is opened here for its genre, which never leaves the server.
 */
export function safeChoices(
  deps: { db: Database; crypto: ItemCrypto },
  who: Who,
): SafeChoices {
  const safes = visibleSafes(deps.db, who);
  const items = itemsIn(
    deps.db,
    safes.map((row) => row.id),
  ).map((row) => {
    const fields = row.kind === "secret" ? openFields(deps.crypto, row) : null;
    return {
      name: row.name,
      kind: row.kind,
      genre: fields?.kind === "secret" ? fields.genre : null,
      safeId: row.safeId,
    };
  });
  return {
    safes: safes.map(({ id, kind, name }) => ({ id, kind, name })),
    items,
  };
}
