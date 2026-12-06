import type { Dm } from "@chagent/shared";
import { expect, test } from "vitest";
import { totalUnread, unreadByWorkspace } from "./unread.ts";

const dms: Dm[] = [
  {
    channelId: "c1",
    workspaceId: "maison",
    agentId: "a1",
    unread: 2,
    muted: false,
    threads: [{ id: "t1", title: "Conversation", main: true, unread: 2 }],
  },
  {
    channelId: "c2",
    workspaceId: "maison",
    agentId: "a2",
    unread: 3,
    muted: false,
    threads: [{ id: "t2", title: "Conversation", main: true, unread: 3 }],
  },
  {
    channelId: "c3",
    workspaceId: "boulot",
    agentId: "a3",
    unread: 0,
    muted: false,
    threads: [{ id: "t3", title: "Conversation", main: true, unread: 0 }],
  },
];

test("sums unread messages per workspace", () => {
  expect(unreadByWorkspace(dms)).toEqual({ maison: 5, boulot: 0 });
});

test("sums every unread message across workspaces", () => {
  expect(totalUnread(dms)).toBe(5);
  expect(totalUnread([])).toBe(0);
});
