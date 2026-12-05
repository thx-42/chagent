import type { SafeMember } from "@chagent/shared";
import { and, eq, isNotNull } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { member, safe, safeMember } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { requireSafe } from "./safes.ts";

type Who = { workspaceId: string; userId: string; memberId: string };

/** A new shared vault; its creator may edit it. */
export function createSharedSafe(db: Database, who: Who, name: string): string {
  const id = newId();
  db.transaction((tx) => {
    tx.insert(safe)
      .values({
        id,
        workspaceId: who.workspaceId,
        kind: "shared",
        ownerUserId: null,
        name,
        createdAt: new Date(),
      })
      .run();
    tx.insert(safeMember)
      .values({ safeId: id, memberId: who.memberId, role: "edit" })
      .run();
  });
  return id;
}

function requireNamedShared(db: Database, who: Who, safeId: string) {
  const row = requireSafe(db, safeId, who, "owner");
  if (row.kind !== "shared" || row.name === null) {
    throw new AppError("SAFE_FIXED", "api:errors.safeFixed");
  }
  return row;
}

/** Deleting a vault deletes its items. */
export function deleteSharedSafe(db: Database, who: Who, safeId: string): void {
  requireNamedShared(db, who, safeId);
  db.delete(safe).where(eq(safe.id, safeId)).run();
}

export function safeMembers(
  db: Database,
  who: Who,
  safeId: string,
): SafeMember[] {
  requireSafe(db, safeId, who, "read");
  return db
    .select({ memberId: safeMember.memberId, role: safeMember.role })
    .from(safeMember)
    .where(eq(safeMember.safeId, safeId))
    .all();
}

/** Who sees a shared vault: humans of the workspace only. */
export function setSafeMembers(
  db: Database,
  who: Who,
  safeId: string,
  members: SafeMember[],
): void {
  const row = requireSafe(db, safeId, who, "owner");
  if (row.kind !== "shared")
    throw new AppError("SAFE_FIXED", "api:errors.safeFixed");
  const humans = new Set(
    db
      .select({ id: member.id })
      .from(member)
      .where(
        and(eq(member.workspaceId, who.workspaceId), isNotNull(member.userId)),
      )
      .all()
      .map((found) => found.id),
  );
  if (members.some((entry) => !humans.has(entry.memberId))) {
    throw new AppError("NOT_FOUND", "api:errors.notFound");
  }
  db.transaction((tx) => {
    tx.delete(safeMember).where(eq(safeMember.safeId, safeId)).run();
    for (const entry of members)
      tx.insert(safeMember)
        .values({ safeId, ...entry })
        .run();
  });
}
