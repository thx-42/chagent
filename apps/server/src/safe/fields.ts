import {
  cardFieldsSchema,
  loginFieldsSchema,
  type SafeFieldsView,
  secretFieldsSchema,
  type TypedFields,
} from "@chagent/shared";
import { z } from "zod";
import type { Sealed } from "../vault/vault.ts";

/** A passkey an agent's browser created: its private key stays here. */
export const passkeyFieldsSchema = z.strictObject({
  kind: z.literal("passkey"),
  rpId: z.string(),
  userName: z.string(),
  credentialId: z.string(),
  /** PKCS#8, base64. */
  privateKey: z.string(),
  userHandle: z.string(),
  signCount: z.number().int().nonnegative(),
});
export type PasskeyFields = z.infer<typeof passkeyFieldsSchema>;

export const storedFieldsSchema = z.discriminatedUnion("kind", [
  loginFieldsSchema,
  secretFieldsSchema,
  cardFieldsSchema,
  passkeyFieldsSchema,
]);
export type StoredFields = z.infer<typeof storedFieldsSchema>;

/** Every value of an item that must never show in a reply or a log. */
export function secretValues(fields: StoredFields): string[] {
  switch (fields.kind) {
    case "login":
      return [fields.password, fields.totp];
    case "secret":
      return [fields.value];
    case "card":
      return [fields.number, fields.cvc];
    case "passkey":
      return [fields.privateKey];
  }
}

/** What the list shows under an item's name. */
export function subtitleOf(fields: TypedFields | PasskeyFields): string {
  switch (fields.kind) {
    case "login":
      return fields.username;
    case "secret":
      return "";
    case "card":
      return `•••• ${fields.number.slice(-4)} · ${fields.expiry}`;
    case "passkey":
      return fields.userName;
  }
}

/** What a human sees of the fields: everything but a passkey's key. */
export function fieldsView(fields: StoredFields): SafeFieldsView {
  if (fields.kind !== "passkey") return fields;
  return { kind: "passkey", rpId: fields.rpId, userName: fields.userName };
}

export type ItemCrypto = {
  seal(place: string[], value: string): Sealed;
  open(
    place: string[],
    sealed: Sealed,
    secrets: (value: string) => string[],
  ): string;
};

/** The fields are bound to their item: moved elsewhere, they do not open. */
const placeOf = (item: { id: string; workspaceId: string }) => [
  "safe_item",
  item.workspaceId,
  item.id,
];

export function sealFields(
  crypto: ItemCrypto,
  item: { id: string; workspaceId: string },
  fields: StoredFields,
): Sealed {
  return crypto.seal(placeOf(item), JSON.stringify(fields));
}

export function openFields(
  crypto: ItemCrypto,
  item: Sealed & { id: string; workspaceId: string },
): StoredFields {
  const text = crypto.open(placeOf(item), item, (value) =>
    secretValues(storedFieldsSchema.parse(JSON.parse(value))),
  );
  return storedFieldsSchema.parse(JSON.parse(text));
}
