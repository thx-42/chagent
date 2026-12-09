import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import type { Database } from "../db/database.ts";
import { syncSecondFactor } from "./second-factor.ts";

/** Paths after which the account's second factors may have changed. */
const changing = new Set([
  "/passkey/verify-registration",
  "/passkey/delete-passkey",
  "/two-factor/disable",
]);

/** Keeps `twoFactorEnabled` true while a passkey or an authenticator remains. */
export function secondFactorHook(db: Database) {
  return createAuthMiddleware(async (ctx) => {
    if (!changing.has(ctx.path)) return;
    const session = await getSessionFromCtx(ctx);
    if (session) syncSecondFactor(db, session.user.id);
  });
}
