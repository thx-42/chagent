import type {
  AgentChangeView,
  AgentHierarchy,
  SidebarMember,
} from "@chagent/shared";
import { expect, test } from "vitest";
import { orgRows } from "./org-tree.ts";

const member = (
  id: string,
  kind: "human" | "agent",
  handle: string,
): SidebarMember => ({
  id,
  kind,
  handle,
  displayName: handle,
  ...(kind === "agent" ? { agentId: `a-${id}` } : {}),
});
const none: AgentHierarchy = {
  reportsTo: null,
  directLine: null,
  heartbeat: null,
  manageReports: null,
};

test("humans on top, a chief under its human, reports under the chief, proposals under their chief", () => {
  const members = [
    member("t", "human", "teo"),
    member("m", "agent", "minou"),
    member("p", "agent", "pixel"),
    member("x", "agent", "loner"),
  ];
  const hierarchies = new Map([
    ["a-m", { ...none, reportsTo: "teo" }],
    ["a-p", { ...none, reportsTo: "minou" }],
  ]);
  const pending: AgentChangeView[] = [
    {
      id: "c1",
      kind: "create",
      status: "pending",
      chiefMemberId: "m",
      handle: "trad",
      name: "Traducteur",
      agentId: null,
      createdAt: "",
      decidedAt: null,
    },
  ];
  const rows = orgRows(members, hierarchies, pending).map((row) =>
    row.map((card) =>
      card.kind === "member" ? card.member.handle : `+${card.change.handle}`,
    ),
  );
  expect(rows).toEqual([["teo"], ["minou", "loner"], ["pixel", "+trad"]]);
});

test("a loop in the chain does not hang and still places everyone", () => {
  const members = [member("a", "agent", "ana"), member("b", "agent", "bob")];
  const hierarchies = new Map([
    ["a-a", { ...none, reportsTo: "bob" }],
    ["a-b", { ...none, reportsTo: "ana" }],
  ]);
  expect(orgRows(members, hierarchies, []).flat()).toHaveLength(2);
});
