import type { SafeRole, SafeView } from "@chagent/shared";
import { and, count, eq, isNull, or } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { member, safe, safeItem, safeMember } from "../db/schema.ts";
import { AppError } from "../errors.ts";

type SafeRow = typeof safe.$inferSelect;
type Who = { workspaceId: string; userId: string; memberId: string };

/** The human's personal vault and the workspace's own shared one exist. */
export function ensureSafes(db: Database, who: Who): void {
  db.transaction((tx) => {
    const personal = tx
      .select({ id: safe.id })
      .from(safe)
      .where(
        and(
          eq(safe.workspaceId, who.workspaceId),
          eq(safe.ownerUserId, who.userId),
        ),
      )
      .get();
    if (!personal) {
      tx.insert(safe)
        .values({
          id: newId(),
          workspaceId: who.workspaceId,
          kind: "personal",
          ownerUserId: who.userId,
          name: null,
          createdAt: new Date(),
        })
        .run();
    }
    ensureWorkspaceSafe(tx, who.workspaceId);
  });
}

/** The workspace's own shared vault, created on first need. */
export function ensureWorkspaceSafe(
  db: Pick<Database, "select" | "insert">,
  workspaceId: string,
): string {
  const found = db
    .select({ id: safe.id })
    .from(safe)
    .where(
      and(
        eq(safe.workspaceId, workspaceId),
        eq(safe.kind, "shared"),
        isNull(safe.name),
      ),
    )
    .get();
  if (found) return found.id;
  const id = newId();
  db.insert(safe)
    .values({
      id,
      workspaceId,
      kind: "shared",
      ownerUserId: null,
      name: null,
      createdAt: new Date(),
    })
    .run();
  return id;
}

function isWorkspaceOwner(db: Database, memberId: string): boolean {
  const row = db
    .select({ role: member.role })
    .from(member)
    .where(eq(member.id, memberId))
    .get();
  return row?.role === "owner";
}

/** What the human may do with a vault; undefined when it is not theirs. */
export function roleIn(
  db: Database,
  row: SafeRow,
  who: Who,
): SafeRole | undefined {
  if (row.workspaceId !== who.workspaceId) return undefined;
  if (row.kind === "personal") {
    return row.ownerUserId === who.userId ? "owner" : undefined;
  }
  if (isWorkspaceOwner(db, who.memberId)) return "owner";
  const granted = db
    .select({ role: safeMember.role })
    .from(safeMember)
    .where(
      and(eq(safeMember.safeId, row.id), eq(safeMember.memberId, who.memberId)),
    )
    .get();
  return granted?.role;
}

/** The vaults a human sees, personal first. */
export function visibleSafes(
  db: Database,
  who: Who,
): (SafeRow & { role: SafeRole })[] {
  const rows = db
    .select()
    .from(safe)
    .where(
      and(
        eq(safe.workspaceId, who.workspaceId),
        or(eq(safe.kind, "shared"), eq(safe.ownerUserId, who.userId)),
      ),
    )
    .orderBy(safe.createdAt)
    .all();
  return rows
    .flatMap((row) => {
      const role = roleIn(db, row, who);
      return role ? [{ ...row, role }] : [];
    })
    .sort(
      (a, b) => Number(b.kind === "personal") - Number(a.kind === "personal"),
    );
}

export function safeView(
  db: Database,
  row: SafeRow & { role: SafeRole },
): SafeView {
  const counted = db
    .select({ n: count() })
    .from(safeItem)
    .where(eq(safeItem.safeId, row.id))
    .get();
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    role: row.role,
    itemCount: counted?.n ?? 0,
  };
}

/** A vault the human may read, or edit when `edit` is asked. */
export function requireSafe(
  db: Database,
  safeId: string,
  who: Who,
  need: "read" | "edit" | "owner",
): SafeRow & { role: SafeRole } {
  const row = db.select().from(safe).where(eq(safe.id, safeId)).get();
  const role = row ? roleIn(db, row, who) : undefined;
  if (!row || !role) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const rank = { read: 0, edit: 1, owner: 2 };
  if (rank[role] < rank[need]) {
    throw new AppError("FORBIDDEN", "api:errors.safeForbidden");
  }
  return { ...row, role };
}
