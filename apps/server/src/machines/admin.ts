import type { Database } from "../db/database.ts";
import { user } from "../db/schema.ts";

/** The instance's administrator: the first account ever created (D-143). */
export function isInstanceAdmin(db: Database, userId: string): boolean {
  const first = db
    .select({ id: user.id })
    .from(user)
    .orderBy(user.createdAt, user.id)
    .limit(1)
    .get();
  return first?.id === userId;
}

/** The administrator's account, for work no one clicked (reconnecting a machine). */
export function instanceAdminId(db: Database): string | undefined {
  return db
    .select({ id: user.id })
    .from(user)
    .orderBy(user.createdAt, user.id)
    .limit(1)
    .get()?.id;
}
