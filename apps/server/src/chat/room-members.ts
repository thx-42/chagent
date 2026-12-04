import { eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { channel, channelMember, member } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export function roomMemberIds(db: Database, channelId: string): string[] {
  return db
    .select({ id: channelMember.memberId })
    .from(channelMember)
    .where(eq(channelMember.channelId, channelId))
    .all()
    .map((row) => row.id);
}

/**
 * Sets who is in a room: everyone (`null`), or the listed members, always
 * with whoever sets it. The agent that answers has to be among them.
 */
export function setRoomMembers(
  db: Database,
  room: { id: string; workspaceId: string },
  input: {
    memberIds: string[] | null;
    authorId: string;
    principalId: string | null;
  },
): void {
  const { memberIds, authorId, principalId } = input;
  const listed = memberIds && [...new Set([...memberIds, authorId])];
  if (listed) {
    const found = db
      .select({ workspaceId: member.workspaceId })
      .from(member)
      .where(inArray(member.id, listed))
      .all();
    if (
      found.length !== listed.length ||
      found.some((row) => row.workspaceId !== room.workspaceId)
    ) {
      throw new AppError("NOT_FOUND", "Membre introuvable.");
    }
    if (principalId !== null && !listed.includes(principalId)) {
      throw new AppError(
        "INVALID_REQUEST",
        "L’agent qui répond doit avoir accès au salon.",
      );
    }
  }
  db.delete(channelMember).where(eq(channelMember.channelId, room.id)).run();
  if (listed) {
    db.insert(channelMember)
      .values(listed.map((memberId) => ({ channelId: room.id, memberId })))
      .run();
  }
  db.update(channel)
    .set({ restricted: listed !== null })
    .where(eq(channel.id, room.id))
    .run();
}
