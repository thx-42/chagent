import { toLocale } from "@felis/shared";
import type { GenericEndpointContext } from "better-auth";
import { APIError } from "better-auth/api";
import { expireCookie } from "better-auth/cookies";
import { and, eq, ne } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { passkey, twoFactor, user } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import type { Transaction } from "./registration.ts";

/** Better Auth's cookie that holds a sign-in waiting for its second factor. */
const pendingCookie = "two_factor";

type Db = Database | Transaction;

/** An authenticator app is set up, and its first code was checked. */
export function hasTotp(db: Db, userId: string): boolean {
  return (
    db
      .select({ id: twoFactor.id })
      .from(twoFactor)
      .where(and(eq(twoFactor.userId, userId), ne(twoFactor.verified, false)))
      .get() !== undefined
  );
}

export function hasPasskey(db: Db, userId: string): boolean {
  return (
    db
      .select({ id: passkey.id })
      .from(passkey)
      .where(eq(passkey.userId, userId))
      .get() !== undefined
  );
}

/**
 * Better Auth asks for a second step at sign-in when `twoFactorEnabled`
 * is set: it holds as long as a passkey or an authenticator app remains.
 */
export function syncSecondFactor(db: Db, userId: string): void {
  const enabled = hasTotp(db, userId) || hasPasskey(db, userId);
  db.update(user)
    .set({ twoFactorEnabled: enabled, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .run();
}

function passwordFirst(ctx: GenericEndpointContext): APIError {
  return APIError.from("UNAUTHORIZED", {
    code: "PASSWORD_FIRST",
    message: translate(
      toLocale(ctx.headers?.get("accept-language")),
      "auth:errors.passwordFirst",
    ),
  });
}

/**
 * A passkey never signs in alone (D-205): it finishes a sign-in that the
 * password started, and only when it belongs to that same account.
 */
export async function acceptPasskeyAsSecondFactor(
  ctx: GenericEndpointContext,
  credentialId: string,
): Promise<void> {
  const cookie = ctx.context.createAuthCookie(pendingCookie);
  const key = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
  if (!key) throw passwordFirst(ctx);
  const { internalAdapter, adapter } = ctx.context;
  const pending = await internalAdapter.findVerificationValue(key);
  if (!pending || new Date(pending.expiresAt).getTime() <= Date.now()) {
    throw passwordFirst(ctx);
  }
  const owner = await adapter.findOne<{ userId: string }>({
    model: "passkey",
    where: [{ field: "credentialID", value: credentialId }],
  });
  if (owner?.userId !== pending.value) throw passwordFirst(ctx);
  const consumed = await internalAdapter.consumeVerificationValue(key);
  if (consumed?.value !== owner.userId) throw passwordFirst(ctx);
  expireCookie(ctx, cookie);
}
