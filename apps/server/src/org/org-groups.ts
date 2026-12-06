import type { CreateGroup, OrgGroup, UpdateGroup } from "@chagent/shared";
import { and, eq, ne } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { agentGroup, orgPlace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import {
  checkNoLoop,
  chiefNotInGroup,
  type GroupRow,
  placeOf,
  putPlace,
  requireGroup,
  requireTargetMember,
  toGroup,
} from "./org-rows.ts";

function ensureNameFree(
  db: Database,
  workspaceId: string,
  name: string,
  exceptId: string | null,
): void {
  const wanted = name.toLowerCase();
  const clash = db
    .select({ id: agentGroup.id, name: agentGroup.name })
    .from(agentGroup)
    .where(eq(agentGroup.workspaceId, workspaceId))
    .all()
    .some((row) => row.id !== exceptId && row.name.toLowerCase() === wanted);
  if (clash) {
    throw new AppError("GROUP_NAME_TAKEN", "api:errors.orgGroupNameTaken", {
      params: { name },
    });
  }
}

export function createGroup(
  db: Database,
  workspaceId: string,
  input: CreateGroup,
): OrgGroup {
  return db.transaction(() => {
    ensureNameFree(db, workspaceId, input.name, null);
    const highest = db
      .select({ position: agentGroup.position })
      .from(agentGroup)
      .where(eq(agentGroup.workspaceId, workspaceId))
      .all()
      .reduce((max, row) => Math.max(max, row.position), -1);
    const row: GroupRow = {
      id: newId(),
      workspaceId,
      name: input.name,
      color: input.color,
      chiefMemberId: null,
      position: highest + 1,
      createdAt: new Date(),
    };
    db.insert(agentGroup).values(row).run();
    return toGroup(row);
  });
}

/** The new chief takes the old one's boss; everyone else answers to it. */
function changeChief(db: Database, group: GroupRow, chiefMemberId: string) {
  if (placeOf(db, chiefMemberId)?.groupId !== group.id) {
    throw chiefNotInGroup();
  }
  const inherited =
    group.chiefMemberId === null
      ? null
      : (placeOf(db, group.chiefMemberId)?.reportsToMemberId ?? null);
  db.update(orgPlace)
    .set({ reportsToMemberId: inherited })
    .where(eq(orgPlace.memberId, chiefMemberId))
    .run();
  db.update(orgPlace)
    .set({ reportsToMemberId: chiefMemberId })
    .where(
      and(eq(orgPlace.groupId, group.id), ne(orgPlace.memberId, chiefMemberId)),
    )
    .run();
  db.update(agentGroup)
    .set({ chiefMemberId })
    .where(eq(agentGroup.id, group.id))
    .run();
}

/** The whole group moves: its chief answers to someone else. */
function moveGroup(
  db: Database,
  input: { workspaceId: string; groupId: string; chiefId: string | null },
  reportsTo: string | null,
) {
  const { workspaceId, groupId, chiefId } = input;
  if (chiefId === null) throw chiefNotInGroup();
  if (reportsTo !== null) {
    requireTargetMember(db, workspaceId, chiefId, reportsTo);
  }
  checkNoLoop(db, chiefId, reportsTo);
  putPlace(db, chiefId, reportsTo, groupId);
}

export function updateGroup(
  db: Database,
  workspaceId: string,
  groupId: string,
  input: UpdateGroup,
): OrgGroup {
  return db.transaction(() => {
    const group = requireGroup(db, workspaceId, groupId);
    const { name, color } = input;
    if (name !== undefined) ensureNameFree(db, workspaceId, name, groupId);
    if (name !== undefined || color !== undefined) {
      db.update(agentGroup)
        .set({
          ...(name !== undefined && { name }),
          ...(color !== undefined && { color }),
        })
        .where(eq(agentGroup.id, groupId))
        .run();
    }
    if (input.chiefMemberId !== undefined) {
      changeChief(db, group, input.chiefMemberId);
    }
    if (input.reportsTo !== undefined) {
      const chiefId = input.chiefMemberId ?? group.chiefMemberId;
      moveGroup(db, { workspaceId, groupId, chiefId }, input.reportsTo);
    }
    return toGroup(requireGroup(db, workspaceId, groupId));
  });
}

/** Its agents stay where they are, without a group. */
export function deleteGroup(
  db: Database,
  workspaceId: string,
  groupId: string,
): void {
  db.transaction(() => {
    requireGroup(db, workspaceId, groupId);
    db.update(orgPlace)
      .set({ groupId: null })
      .where(eq(orgPlace.groupId, groupId))
      .run();
    db.delete(agentGroup).where(eq(agentGroup.id, groupId)).run();
  });
}
