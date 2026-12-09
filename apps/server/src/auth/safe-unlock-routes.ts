import {
  type SafeState,
  safeStateSchema,
  safeUnlockSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import { csrf } from "hono/csrf";
import { jsonBody } from "../api/validate.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { Unlocks } from "../safe/unlocks.ts";
import type { Auth } from "./auth.ts";
import { hasPassword } from "./password-account.ts";
import type { ToAuth } from "./password-routes.ts";

/** A passkey sign-in this recent stands for "it is really you" (D-097). */
export const freshMs = 5 * 60_000;

type Deps = {
  auth: Auth;
  db: Database;
  origin: string;
  toAuth: ToAuth;
  unlocks: Unlocks;
};

async function sessionOf(auth: Auth, context: Context) {
  const found = await auth.api.getSession({ headers: context.req.raw.headers });
  if (!found) {
    throw new AppError("UNAUTHENTICATED", "common:errors.unauthenticated");
  }
  return found;
}

/** Asks Better Auth through its own route, so that its rate limit applies. */
async function authAccepts(
  deps: Deps,
  context: Context,
  path: string,
  body: object,
): Promise<boolean> {
  const headers = new Headers(context.req.raw.headers);
  headers.set("content-type", "application/json");
  headers.delete("content-length");
  const request = new Request(new URL(`/api/auth${path}`, context.req.url), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const response = await deps.toAuth(context, request);
  if (response.status === 429) {
    throw new AppError("TOO_MANY_TRIES", "api:errors.safeTooManyTries");
  }
  return response.ok;
}

/**
 * Opening the vault space: signed in again (a recent passkey sign-in, or
 * the password now), then a two-factor code, each time (D-097).
 */
export function safeUnlockRoutes(deps: Deps) {
  const { auth, db, unlocks } = deps;
  async function state(context: Context): Promise<SafeState> {
    const { session, user } = await sessionOf(auth, context);
    const remaining = unlocks.remaining(session.id);
    return safeStateSchema.parse({
      unlocked: remaining !== undefined,
      remainingMs: remaining ?? null,
      twoFactor: user.twoFactorEnabled === true,
      hasPassword: hasPassword(db, user.id),
      fresh:
        Date.now() - session.createdAt.getTime() < freshMs &&
        !unlocks.claimed(session.id),
    });
  }
  return new Hono()
    .use("/api/safe/*", csrf({ origin: deps.origin }))
    .get("/api/safe/state", async (context) =>
      context.json(await state(context)),
    )
    .post("/api/safe/unlock", jsonBody(safeUnlockSchema), async (context) => {
      const input = context.req.valid("json");
      const { session, user } = await sessionOf(auth, context);
      if (user.twoFactorEnabled !== true) {
        throw new AppError(
          "SAFE_TWO_FACTOR_REQUIRED",
          "api:errors.safeTwoFactorRequired",
        );
      }
      if (input.password !== undefined) {
        const ok = await authAccepts(deps, context, "/verify-password", {
          password: input.password,
        });
        if (!ok)
          throw new AppError("SAFE_BAD_PASSWORD", "api:errors.safeBadPassword");
      } else if (
        Date.now() - session.createdAt.getTime() >= freshMs ||
        unlocks.claimed(session.id)
      ) {
        throw new AppError("SAFE_REAUTH", "api:errors.safeReauth");
      }
      const code = input.code.replace(/\s/g, "");
      const path = input.backup
        ? "/two-factor/verify-backup-code"
        : "/two-factor/verify-totp";
      if (!(await authAccepts(deps, context, path, { code }))) {
        throw new AppError("SAFE_BAD_CODE", "api:errors.safeBadCode");
      }
      if (input.password === undefined) unlocks.claim(session.id);
      unlocks.open(session.id);
      return context.json(await state(context));
    })
    .post("/api/safe/ping", async (context) => {
      const { session } = await sessionOf(auth, context);
      unlocks.touch(session.id);
      return context.json(await state(context));
    })
    .post("/api/safe/lock", async (context) => {
      const { session } = await sessionOf(auth, context);
      unlocks.close(session.id);
      return context.body(null, 204);
    });
}
