import { toLocale } from "@chagent/shared";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { passkey } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import { hasPassword } from "./password-account.ts";

export function passkeyHooks(db: Database) {
  return createAuthMiddleware(async (ctx) => {
    if (ctx.path === "/passkey/verify-registration") {
      // Sign in the new account, without stacking sessions when a
      // signed-in user adds a passkey.
      const session = await getSessionFromCtx(ctx);
      return { context: { body: { createSession: !session } } };
    }
    if (ctx.path === "/passkey/delete-passkey") {
      const session = await getSessionFromCtx(ctx);
      if (!session) return;
      const owned = db
        .select({ id: passkey.id })
        .from(passkey)
        .where(eq(passkey.userId, session.user.id))
        .all();
      if (owned.length <= 1 && !hasPassword(db, session.user.id)) {
        throw APIError.from("CONFLICT", {
          code: "LAST_PASSKEY",
          message: translate(
            toLocale(ctx.headers?.get("accept-language")),
            "auth:errors.lastPasskey",
          ),
        });
      }
    }
  });
}
