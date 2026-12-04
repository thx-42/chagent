import type { Sidebar } from "@chagent/shared";

export type FirstThread = { roomId: string; threadId: string };

/** The conversation of the first room. */
export function firstThread(
  sidebar: Sidebar | undefined,
): FirstThread | undefined {
  const room = sidebar?.rooms[0];
  if (room === undefined) return undefined;
  return { roomId: room.id, threadId: room.mainThreadId };
}
