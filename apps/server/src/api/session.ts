import { and, eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import { member } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export type SessionEnv = { Variables: { userId: string; sessionId: string } };

export function requireUser(auth: Auth) {
  return createMiddleware<SessionEnv>(async (context, next) => {
    const session = await auth.api.getSession({
      headers: context.req.raw.headers,
    });
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "common:errors.unauthenticated");
    }
    context.set("userId", session.user.id);
    context.set("sessionId", session.session.id);
    await next();
  });
}

/** The user's membership of a workspace. Outsiders learn nothing about it. */
export function requireMember(
  db: Database,
  userId: string,
  workspaceId: string,
) {
  const found = db
    .select()
    .from(member)
    .where(and(eq(member.userId, userId), eq(member.workspaceId, workspaceId)))
    .get();
  if (!found) {
    throw new AppError("NOT_FOUND", "api:errors.workspaceNotFound");
  }
  return found;
}
