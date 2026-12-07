import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { member, safe, safeItem } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { parseVaultRef } from "../vault/refs.ts";
import { type ItemCrypto, openFields, type StoredFields } from "./fields.ts";
import { roleIn } from "./safes.ts";

const notFound = () =>
  new AppError("SECRET_NOT_FOUND", "common:errors.vault.secretNotFound");

/**
 * The fields of a vault item a human uses for chagent itself (D-155): a Git
 * key, an SSH key. The item is named by `{{vault:name}}` and must be one the
 * person may use: from a shared vault they have a role in, or their own.
 */
export function humanItemFields(
  deps: { db: Database; crypto: ItemCrypto },
  who: { workspaceId: string; userId: string },
  ref: string,
): StoredFields {
  const name = parseVaultRef(ref);
  const found = deps.db
    .select({ item: safeItem, safe })
    .from(safeItem)
    .innerJoin(safe, eq(safe.id, safeItem.safeId))
    .where(
      and(eq(safeItem.workspaceId, who.workspaceId), eq(safeItem.name, name)),
    )
    .get();
  const person = deps.db
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.userId, who.userId),
        eq(member.workspaceId, who.workspaceId),
      ),
    )
    .get();
  if (!found || !person) throw notFound();
  const role = roleIn(deps.db, found.safe, { ...who, memberId: person.id });
  if (role === undefined) throw notFound();
  return openFields(deps.crypto, found.item);
}

/** The main secret of an item: a login's password, a secret's value. */
export function humanItemSecret(fields: StoredFields): string {
  if (fields.kind === "secret") return fields.value;
  if (fields.kind === "login") return fields.password;
  throw notFound();
}
