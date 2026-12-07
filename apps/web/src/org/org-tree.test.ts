import type { AgentChangeView, Org, SidebarMember } from "@chagent/shared";
import { expect, test } from "vitest";
import { type OrgNode, orgForest } from "./org-tree.ts";

const member = (
  id: string,
  kind: "human" | "agent" = "agent",
): SidebarMember => ({
  id,
  kind,
  handle: id,
  displayName: id,
  ...(kind === "agent" ? { agentId: `a-${id}` } : {}),
});

const shape = (node: OrgNode): string => {
  const { card } = node;
  const name =
    card.kind === "member"
      ? card.member.handle
      : card.kind === "proposed"
        ? `+${card.change.handle}`
        : `[${card.group.name}:${[card.chief, ...card.crew]
            .map((entry) => entry?.member.handle)
            .join(",")}]`;
  const below = node.reports.map(shape).join(" ");
  return below ? `${name}(${below})` : name;
};

const forest = (
  members: SidebarMember[],
  org: Org,
  pending: AgentChangeView[] = [],
) => orgForest({ members, org, hierarchies: new Map(), pending });

test("groups hang as frames under their chief's boss; agents with no place stay apart", () => {
  const members = ["teo", "minou", "archi", "veille", "pixel", "trad"].map(
    (id) => member(id, id === "teo" ? "human" : "agent"),
  );
  const org: Org = {
    groups: [
      {
        id: "g",
        name: "Recherche",
        color: "blue",
        chiefMemberId: "archi",
        position: 0,
      },
    ],
    places: [
      { memberId: "minou", reportsTo: "teo", groupId: null },
      { memberId: "archi", reportsTo: "minou", groupId: "g" },
      { memberId: "veille", reportsTo: "archi", groupId: "g" },
      { memberId: "pixel", reportsTo: "veille", groupId: null },
    ],
  };
  const proposal = {
    id: "c",
    handle: "neo",
    chiefMemberId: "minou",
  } as AgentChangeView;
  const chart = forest(members, org, [proposal]);
  expect(chart.roots.map(shape)).toEqual([
    "teo(minou([Recherche:archi,veille](pixel) +neo))",
  ]);
  expect(chart.loose.map((card) => card.member.handle)).toEqual(["trad"]);
});

test("without groups the chart is the plain tree, and a loop still shows", () => {
  const members = ["teo", "a", "b", "c", "d"].map((id) =>
    member(id, id === "teo" ? "human" : "agent"),
  );
  const chart = forest(members, {
    groups: [],
    places: [
      { memberId: "a", reportsTo: "teo", groupId: null },
      { memberId: "b", reportsTo: "teo", groupId: null },
      { memberId: "c", reportsTo: "d", groupId: null },
      { memberId: "d", reportsTo: "c", groupId: null },
    ],
  });
  expect(chart.roots.map(shape)).toEqual(["teo(a b)", "c(d)"]);
  expect(chart.loose).toEqual([]);
});
