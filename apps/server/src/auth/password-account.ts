import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { account, passkey, session, twoFactor, user } from "../db/schema.ts";
import type { Transaction } from "./registration.ts";

const credential = "credential";

export function hasPassword(
  db: Database | Transaction,
  userId?: string,
): boolean {
  const owner = userId === undefined ? undefined : eq(account.userId, userId);
  return (
    db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.providerId, credential), owner))
      .get() !== undefined
  );
}

/** Sets the password Better Auth checks, replacing any previous one. */
export function storePassword(
  tx: Transaction,
  userId: string,
  passwordHash: string,
): void {
  const now = new Date();
  const updated = tx
    .update(account)
    .set({ password: passwordHash, updatedAt: now })
    .where(and(eq(account.userId, userId), eq(account.providerId, credential)))
    .run();
  if (updated.changes > 0) return;
  tx.insert(account)
    .values({
      id: newId(),
      accountId: userId,
      providerId: credential,
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

/**
 * A recovery proves access to the server, not to the lost second factors:
 * it removes the passkeys and the authenticator app, and closes every open
 * session.
 */
export function resetSecondFactor(tx: Transaction, userId: string): void {
  tx.delete(twoFactor).where(eq(twoFactor.userId, userId)).run();
  tx.delete(passkey).where(eq(passkey.userId, userId)).run();
  tx.update(user)
    .set({ twoFactorEnabled: false, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .run();
  tx.delete(session).where(eq(session.userId, userId)).run();
}
