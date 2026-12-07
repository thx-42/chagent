import type { TypedFields } from "@chagent/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { member, safe, user } from "../db/schema.ts";
import type { ItemCrypto } from "./fields.ts";
import { saveItem } from "./items.ts";
import { ensureSafes } from "./safes.ts";

/**
 * For tests: a person who owns the workspace, and an item in its shared
 * vault, as a human would add it; gives the `{{vault:name}}` reference.
 */
export function personWithItem(
  deps: { db: Database; crypto: ItemCrypto },
  input: {
    workspaceId: string;
    userId: string;
    name: string;
    fields: TypedFields;
  },
): string {
  const { db } = deps;
  const now = new Date();
  const userId = input.userId;
  const found = db.select().from(user).where(eq(user.id, userId)).get();
  if (!found) {
    db.insert(user)
      .values({
        id: userId,
        name: userId,
        email: `${userId}@test.invalid`,
        handle: userId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
  db.insert(member)
    .values({
      id: `member-${userId}`,
      workspaceId: input.workspaceId,
      userId,
      role: "owner",
    })
    .onConflictDoNothing()
    .run();
  const seat = db
    .select({ id: member.id })
    .from(member)
    .where(
      and(eq(member.workspaceId, input.workspaceId), eq(member.userId, userId)),
    )
    .get();
  if (!seat) throw new Error("no member for the test person");
  const memberId = seat.id;
  const who = { workspaceId: input.workspaceId, userId, memberId };
  ensureSafes(db, who);
  const shared = db
    .select({ id: safe.id })
    .from(safe)
    .where(
      and(eq(safe.workspaceId, input.workspaceId), isNull(safe.ownerUserId)),
    )
    .get();
  if (!shared) throw new Error("no shared vault in the test workspace");
  saveItem(deps, who, {
    safeId: shared.id,
    name: input.name,
    description: "",
    sites: [],
    allAgents: false,
    agentIds: [],
    fields: input.fields,
  });
  return `{{vault:${input.name}}}`;
}
