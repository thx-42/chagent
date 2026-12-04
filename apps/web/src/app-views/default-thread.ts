import type { Sidebar } from "@chagent/shared";

export type FirstThread = { roomId: string; threadId: string };

/** Picks the first thread of the first room that has one. */
export function firstThread(
  sidebar: Sidebar | undefined,
): FirstThread | undefined {
  const room = sidebar?.rooms.find((entry) => entry.threads.length > 0);
  const thread = room?.threads[0];
  if (room === undefined || thread === undefined) return undefined;
  return { roomId: room.id, threadId: thread.id };
}
