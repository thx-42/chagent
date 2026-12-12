import { and, eq, isNull } from "drizzle-orm";
import { contextMessages } from "../chat/lineage.ts";
import type { Database } from "../db/database.ts";
import { member, provider, user, workspace } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export type ProviderRow = typeof provider.$inferSelect;

/** The account a provider stands on: itself, or the one lent to it. */
export function sourceOf(db: Database, row: ProviderRow): ProviderRow {
  if (row.lentFromId === null) return row;
  const source = db
    .select()
    .from(provider)
    .where(eq(provider.id, row.lentFromId))
    .get();
  if (!source) {
    throw new AppError("UNKNOWN_PROVIDER", "runs:errors.providerGone", {
      params: { name: row.name },
    });
  }
  return source;
}

/** Whose own space holds this account, and what they are called. */
export function ownerOf(db: Database, source: ProviderRow) {
  return db
    .select({ id: user.id, name: user.name })
    .from(workspace)
    .innerJoin(user, eq(user.id, workspace.ownerUserId))
    .where(eq(workspace.id, source.workspaceId))
    .get();
}

/**
 * The human a thread is being answered for: whoever spoke last in what the
 * agent reads. Nobody when agents work on their own.
 */
export function speakerIn(db: Database, threadId: string): string | undefined {
  const humans = new Map(
    db
      .select({ id: member.id, userId: member.userId })
      .from(member)
      .all()
      .flatMap((row) => (row.userId ? [[row.id, row.userId] as const] : [])),
  );
  return contextMessages(db, threadId)
    .map((entry) => humans.get(entry.authorMemberId))
    .findLast((userId) => userId !== undefined);
}

/** The speaker's own account of the same service, from their space. */
function ownAccount(
  db: Database,
  userId: string,
  like: ProviderRow,
): ProviderRow | undefined {
  return db
    .select({ row: provider })
    .from(provider)
    .innerJoin(workspace, eq(workspace.id, provider.workspaceId))
    .where(
      and(
        eq(workspace.ownerUserId, userId),
        eq(provider.preset, like.preset),
        // Another address is another service.
        eq(provider.baseUrl, like.baseUrl),
        isNull(provider.lentFromId),
      ),
    )
    .get()?.row;
}

function othersIn(db: Database, workspaceId: string, ownerId: string) {
  return db
    .select({ userId: member.userId })
    .from(member)
    .where(eq(member.workspaceId, workspaceId))
    .all()
    .some((row) => row.userId !== null && row.userId !== ownerId);
}

/**
 * The credentials a provider is used with, for this human (D-213). A workspace
 * account serves everyone. A lent one serves everyone only if its owner allows
 * it; otherwise the others think with their own account of the same service.
 */
export function accountFor(
  db: Database,
  row: ProviderRow,
  userId: string | undefined,
): ProviderRow {
  if (row.lentFromId === null) return row;
  const source = sourceOf(db, row);
  const owner = ownerOf(db, source);
  const stillThere =
    owner &&
    db
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.workspaceId, row.workspaceId),
          eq(member.userId, owner.id),
        ),
      )
      .get();
  if (!stillThere) {
    throw new AppError("UNKNOWN_PROVIDER", "runs:errors.providerGone", {
      params: { name: row.name },
    });
  }
  if (!row.ownerOnly || userId === owner.id) return source;
  // Nobody speaks (agents on their own, a workflow): the owner's private
  // account is not spent for others, so it serves only a space of one human.
  if (userId === undefined) {
    if (othersIn(db, row.workspaceId, owner.id)) {
      throw new AppError("PROVIDER_PRIVATE", "providers:errors.private", {
        params: { owner: owner.name, provider: row.name },
      });
    }
    return source;
  }
  const own = ownAccount(db, userId, source);
  if (own) return own;
  throw new AppError("PROVIDER_PRIVATE", "providers:errors.private", {
    params: { owner: owner.name, provider: row.name },
  });
}
