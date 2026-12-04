import type { Sidebar } from "@chagent/shared";
import { expect, test } from "vitest";
import { firstThread } from "./default-thread.ts";

function sidebar(
  rooms: Array<{ id: string; threads: Array<{ id: string; title: string }> }>,
): Sidebar {
  return {
    rooms: rooms.map((room) => ({
      ...room,
      name: room.id,
      principalAgentMemberId: null,
      categoryId: null,
    })),
    categories: [],
    members: [],
  };
}

test("returns the first thread of the first non-empty room", () => {
  expect(
    firstThread(
      sidebar([
        { id: "r1", threads: [] },
        {
          id: "r2",
          threads: [
            { id: "t1", title: "Un" },
            { id: "t2", title: "Deux" },
          ],
        },
      ]),
    ),
  ).toEqual({ roomId: "r2", threadId: "t1" });
});

test("returns undefined when no room has a thread", () => {
  expect(firstThread(sidebar([]))).toBeUndefined();
  expect(firstThread(undefined)).toBeUndefined();
});
