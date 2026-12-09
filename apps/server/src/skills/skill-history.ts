import type {
  SkillAuthor,
  SkillMeta,
  SkillRevision,
  SkillRevisionAction,
} from "@chagent/shared";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { agent, member, skillRevision, skillUse, user } from "../db/schema.ts";

type RevisionInput = {
  workspaceId: string;
  name: string;
  action: SkillRevisionAction;
  authorMemberId: string | null;
  description: string;
  body: string;
};

type UseInput = {
  workspaceId: string;
  name: string;
  agentMemberId: string;
  threadId: string | null;
};

/** A skill with no revision yet, as the list shows it. */
export function emptySkillMeta(): SkillMeta {
  return {
    createdBy: null,
    createdAt: null,
    updatedBy: null,
    updatedAt: null,
    uses: 0,
    lastUsedAt: null,
    usedBy: [],
  };
}

export function recordRevision(db: Database, input: RevisionInput): void {
  db.insert(skillRevision)
    .values({
      id: newId(),
      workspaceId: input.workspaceId,
      name: input.name,
      action: input.action,
      authorMemberId: input.authorMemberId,
      description: input.description,
      body: input.body,
      createdAt: new Date(),
    })
    .run();
}

export function recordUse(db: Database, input: UseInput): void {
  db.insert(skillUse)
    .values({
      id: newId(),
      workspaceId: input.workspaceId,
      name: input.name,
      agentMemberId: input.agentMemberId,
      threadId: input.threadId,
      usedAt: new Date(),
    })
    .run();
}

/** Members as authors: the agent's handle, or the human's display name. */
function authorsOf(
  db: Database,
  memberIds: string[],
): Map<string, SkillAuthor> {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) return new Map();
  const rows = db
    .select({
      memberId: member.id,
      agentId: member.agentId,
      agentHandle: agent.handle,
      userName: user.name,
    })
    .from(member)
    .leftJoin(agent, eq(agent.id, member.agentId))
    .leftJoin(user, eq(user.id, member.userId))
    .where(inArray(member.id, ids))
    .all();
  return new Map(
    rows.map((row) => [
      row.memberId,
      {
        memberId: row.memberId,
        name: row.agentHandle ?? row.userName ?? row.memberId,
        agentId: row.agentId ?? null,
      },
    ]),
  );
}

function authorOf(
  authors: Map<string, SkillAuthor>,
  memberId: string | null,
): SkillAuthor | null {
  return memberId === null ? null : (authors.get(memberId) ?? null);
}

function toRevision(
  row: typeof skillRevision.$inferSelect,
  authors: Map<string, SkillAuthor>,
): SkillRevision {
  return {
    id: row.id,
    action: row.action,
    author: authorOf(authors, row.authorMemberId),
    description: row.description,
    body: row.body,
    createdAt: row.createdAt.getTime(),
  };
}

/** The latest 50 revisions of one skill, newest first. */
export function skillRevisions(
  db: Database,
  workspaceId: string,
  name: string,
): SkillRevision[] {
  const rows = db
    .select()
    .from(skillRevision)
    .where(
      and(
        eq(skillRevision.workspaceId, workspaceId),
        eq(skillRevision.name, name),
      ),
    )
    .orderBy(desc(skillRevision.createdAt), sql`rowid DESC`)
    .limit(50)
    .all();
  const authors = authorsOf(
    db,
    rows.flatMap((row) =>
      row.authorMemberId === null ? [] : [row.authorMemberId],
    ),
  );
  return rows.map((row) => toRevision(row, authors));
}

/** One revision of one skill, or null when it belongs elsewhere. */
export function skillRevisionById(
  db: Database,
  workspaceId: string,
  name: string,
  id: string,
): SkillRevision | null {
  const row = db
    .select()
    .from(skillRevision)
    .where(
      and(
        eq(skillRevision.workspaceId, workspaceId),
        eq(skillRevision.name, name),
        eq(skillRevision.id, id),
      ),
    )
    .get();
  if (!row) return null;
  return toRevision(
    row,
    authorsOf(db, row.authorMemberId === null ? [] : [row.authorMemberId]),
  );
}

/** Authors, last write and uses of every skill of the workspace. */
export function skillMetas(
  db: Database,
  workspaceId: string,
): Map<string, SkillMeta> {
  const revisions = db
    .select()
    .from(skillRevision)
    .where(eq(skillRevision.workspaceId, workspaceId))
    .orderBy(asc(skillRevision.createdAt), sql`rowid ASC`)
    .all();
  const uses = db
    .select()
    .from(skillUse)
    .where(eq(skillUse.workspaceId, workspaceId))
    .orderBy(asc(skillUse.usedAt), sql`rowid ASC`)
    .all();
  const authors = authorsOf(db, [
    ...revisions.flatMap((row) =>
      row.authorMemberId === null ? [] : [row.authorMemberId],
    ),
    ...uses.map((row) => row.agentMemberId),
  ]);
  const metas = new Map<string, SkillMeta>();
  for (const row of revisions) {
    const meta = metas.get(row.name) ?? emptySkillMeta();
    if (row.action === "create" && meta.createdAt === null) {
      meta.createdAt = row.createdAt.getTime();
      meta.createdBy = authorOf(authors, row.authorMemberId);
    }
    meta.updatedAt = row.createdAt.getTime();
    meta.updatedBy = authorOf(authors, row.authorMemberId);
    metas.set(row.name, meta);
  }
  for (const row of uses) {
    const meta = metas.get(row.name) ?? emptySkillMeta();
    const author = authorOf(authors, row.agentMemberId);
    const agentId = author?.agentId ?? row.agentMemberId;
    const usedAt = row.usedAt.getTime();
    meta.uses += 1;
    meta.lastUsedAt = usedAt;
    const known = meta.usedBy.find((entry) => entry.agentId === agentId);
    if (known) {
      known.uses += 1;
      known.lastUsedAt = usedAt;
    } else {
      meta.usedBy.push({
        agentId,
        name: author?.name ?? row.agentMemberId,
        uses: 1,
        lastUsedAt: usedAt,
      });
    }
    metas.set(row.name, meta);
  }
  for (const meta of metas.values()) {
    meta.usedBy.sort((left, right) => right.lastUsedAt - left.lastUsedAt);
  }
  return metas;
}
