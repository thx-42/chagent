import type { SidebarMember } from "@chagent/shared";
import { expect, test } from "vitest";
import { presentInProject } from "./project-present.ts";

const member = (id: string, kind: "human" | "agent", agentId?: string) =>
  ({ id, kind, ...(agentId && { agentId }) }) as SidebarMember;

test("the humans and the agents with a right are in the project's conversation", () => {
  const members = [
    member("h", "human"),
    member("m", "agent", "moka"),
    member("p", "agent", "pivo"),
    member("r", "agent", "rio"),
  ];
  const rights = {
    agents: [
      { agentId: "moka", right: "edit" as const },
      { agentId: "pivo", right: "none" as const },
      { agentId: "rio", right: "read" as const },
    ],
  };
  expect(presentInProject(members, rights).map((one) => one.id)).toEqual([
    "h",
    "m",
    "r",
  ]);
  expect(presentInProject(members, undefined).map((one) => one.id)).toEqual([
    "h",
  ]);
});
