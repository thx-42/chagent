import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { handle, user } from "../db/schema.ts";

/** A handle is free when neither the namespace nor a user owns it. */
export function isHandleAvailable(db: Database, name: string): boolean {
  const owned = db
    .select({ handle: handle.handle })
    .from(handle)
    .where(eq(handle.handle, name))
    .get();
  if (owned) return false;
  const account = db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.handle, name))
    .get();
  return !account;
}
