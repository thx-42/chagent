import type { Sidebar } from "@chagent/shared";
import { expect, test } from "vitest";
import { firstThread } from "./default-thread.ts";

function sidebar(ids: string[]): Sidebar {
  return {
    rooms: ids.map((id) => ({
      id,
      name: id,
      description: "",
      mainThreadId: `main-${id}`,
      principalAgentMemberId: null,
      categoryId: null,
      muted: false,
      unread: 0,
      working: [],
      threads: [{ id: `sub-${id}`, title: "Un fil", unread: 0, working: [] }],
    })),
    categories: [],
    members: [],
  };
}

test("lands in the first room, never in one of its threads", () => {
  expect(firstThread(sidebar(["r1", "r2"]))).toEqual({
    roomId: "r1",
    threadId: "main-r1",
  });
});

test("returns undefined without a room", () => {
  expect(firstThread(sidebar([]))).toBeUndefined();
  expect(firstThread(undefined)).toBeUndefined();
});
