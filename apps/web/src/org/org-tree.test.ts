import type {
  AgentChangeView,
  AgentHierarchy,
  SidebarMember,
} from "@chagent/shared";
import { expect, test } from "vitest";
import { type OrgNode, orgForest } from "./org-tree.ts";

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

const shape = (node: OrgNode): string => {
  const name =
    node.card.kind === "member"
      ? node.card.member.handle
      : `+${node.card.change.handle}`;
  const below = node.reports.map(shape).join(" ");
  return below ? `${name}(${below})` : name;
};

test("a chief under its human, reports under the chief, proposals with them", () => {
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
  const forest = orgForest(members, hierarchies, pending);
  expect(forest.humans.map(shape)).toEqual(["teo(minou(pixel +trad))"]);
  expect(forest.alone.map(shape)).toEqual(["loner"]);
});

test("a loop in the chain does not hang and still places everyone", () => {
  const members = [member("a", "agent", "ana"), member("b", "agent", "bob")];
  const hierarchies = new Map([
    ["a-a", { ...none, reportsTo: "bob" }],
    ["a-b", { ...none, reportsTo: "ana" }],
  ]);
  expect(orgForest(members, hierarchies, []).alone.map(shape)).toEqual([
    "ana(bob)",
  ]);
});
