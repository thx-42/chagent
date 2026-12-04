import type { Sidebar, SidebarMember, SidebarRoom } from "@chagent/shared";

/** The room a conversation belongs to, if it is a room's. */
export function roomOf(
  sidebar: Sidebar | undefined,
  threadId: string | undefined,
): SidebarRoom | undefined {
  return sidebar?.rooms.find(
    (room) =>
      room.mainThreadId === threadId ||
      room.threads.some((thread) => thread.id === threadId),
  );
}

/** Who is in a room; everyone outside rooms and in open ones. */
export function presentIn(
  room: SidebarRoom | undefined,
  members: readonly SidebarMember[],
): SidebarMember[] {
  const ids = room?.memberIds;
  return ids ? members.filter((m) => ids.includes(m.id)) : [...members];
}
