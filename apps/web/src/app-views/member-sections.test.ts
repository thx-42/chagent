import type { SidebarMember } from "@chagent/shared";
import { expect, test } from "vitest";
import { memberSections } from "./members-list.tsx";

const person = (id: string, kind: "human" | "agent" = "agent") =>
  ({ id, kind, handle: id, displayName: id }) as SidebarMember;

test("humans, the agents with no group, then each group with its chief first", () => {
  const members = [
    person("teo", "human"),
    person("minou"),
    person("veille"),
    person("archi"),
  ];
  const sections = memberSections(
    members,
    {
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
        { memberId: "veille", reportsTo: "archi", groupId: "g" },
        { memberId: "archi", reportsTo: "minou", groupId: "g" },
      ],
    },
    { humans: "Humains", agents: "Sans groupe" },
  );
  expect(sections.map((s) => [s.title, s.members.map((m) => m.id)])).toEqual([
    ["Humains", ["teo"]],
    ["Sans groupe", ["minou"]],
    ["Recherche", ["archi", "veille"]],
  ]);
});
