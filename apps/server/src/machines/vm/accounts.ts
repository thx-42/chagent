import type { VmAccount } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { vmAccount } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import type { ItemCrypto } from "../../safe/fields.ts";
import { humanItemFields, humanItemSecret } from "../../safe/human-items.ts";
import { digitaloceanProvider } from "./digitalocean.ts";
import { hetznerProvider } from "./hetzner.ts";
import type { VmProvider } from "./provider.ts";

/** Where providers are called and how long a new server may take; tests shorten both. */
export type VmOptions = {
  /** Hetzner Cloud's API base, a local fake in tests. */
  hetznerUrl?: string;
  /** DigitalOcean's API base, a local fake in tests. */
  digitaloceanUrl?: string;
  /** The SSH port of created servers (22). */
  sshPort?: number;
  /** Between two looks at a starting server or a running action. */
  pollMs?: number;
  /** How long a new server may take to answer over SSH, cloud-init done. */
  bootTimeoutMs?: number;
};

export type VmAccountRow = typeof vmAccount.$inferSelect;

export function toVmAccount(row: VmAccountRow): VmAccount {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    kind: row.kind,
    name: row.name,
    apiKeyRef: row.apiKeyRef,
    region: row.region,
    size: row.size,
  };
}

export function findVmAccount(db: Database, id: string): VmAccountRow {
  const row = db.select().from(vmAccount).where(eq(vmAccount.id, id)).get();
  if (!row) {
    throw new AppError(
      "VM_ACCOUNT_NOT_FOUND",
      "machines:errors.vmAccountNotFound",
    );
  }
  return row;
}

/**
 * The account's provider, its API key opened in the vault of the person who
 * clicked (D-155): only now, for these calls, never kept nor logged.
 */
export function providerOf(
  deps: { db: Database; vault: ItemCrypto; options?: VmOptions | undefined },
  account: VmAccountRow,
  userId: string,
): VmProvider {
  if (account.kind === "boat") {
    throw new AppError(
      "VM_PROVIDER_UNSUPPORTED",
      "machines:errors.vmProviderUnsupported",
    );
  }
  const apiKey = humanItemSecret(
    humanItemFields(
      { db: deps.db, crypto: deps.vault },
      { workspaceId: account.workspaceId, userId },
      account.apiKeyRef,
    ),
  );
  if (account.kind === "digitalocean") {
    return digitaloceanProvider({
      apiKey,
      baseUrl: deps.options?.digitaloceanUrl,
      pollMs: deps.options?.pollMs,
    });
  }
  return hetznerProvider({ apiKey, baseUrl: deps.options?.hetznerUrl });
}
