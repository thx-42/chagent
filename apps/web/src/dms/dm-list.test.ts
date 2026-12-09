import type { AgentSummary, Dm } from "@chagent/shared";
import { expect, test } from "vitest";
import { dmEntries } from "./dm-list.ts";

const agent = (id: string, name: string) => ({ id, name }) as AgentSummary;
const dm = (agentId: string, unread: number) => ({ agentId, unread }) as Dm;

test("unread conversations first, then the others, then agents never written to", () => {
  const agents = [
    agent("a", "Ana"),
    agent("b", "Bob"),
    agent("c", "Cleo"),
    agent("d", "Dina"),
  ];
  const order = dmEntries(agents, [dm("d", 2), dm("c", 0)]);
  expect(order.map((entry) => entry.agent.name)).toEqual([
    "Dina",
    "Cleo",
    "Ana",
    "Bob",
  ]);
});
