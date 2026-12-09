import type { AgentSummary } from "@chagent/shared";
import { agentAppearanceSchema } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import { filterAgents } from "./filter.ts";

const agents: AgentSummary[] = [
  {
    id: "a1",
    workspaceId: "w1",
    handle: "minou",
    name: "Minou",
    title: "",
    description: "",
    appearance: agentAppearanceSchema.parse({ hue: 40, pattern: "solid" }),
    provider: "anthropic",
    model: "claude",
    busy: false,
  },
  {
    id: "a2",
    workspaceId: "w1",
    handle: "pixel",
    name: "Pixel le chat",
    title: "",
    description: "",
    appearance: agentAppearanceSchema.parse({ hue: 200, pattern: "spots" }),
    provider: "openai",
    model: "gpt",
    busy: false,
  },
  {
    id: "a3",
    workspaceId: "w1",
    handle: "ombre",
    name: "Pixel sombre",
    title: "",
    description: "",
    appearance: agentAppearanceSchema.parse({ hue: 160, pattern: "patch" }),
    provider: "openai",
    model: "gpt",
    busy: true,
  },
];

describe("filterAgents", () => {
  it("returns every agent for an empty query", () => {
    expect(filterAgents(agents, "   ")).toEqual(agents);
  });

  it("matches names case-insensitively", () => {
    expect(filterAgents(agents, "PIXEL").map((agent) => agent.id)).toEqual([
      "a2",
      "a3",
    ]);
  });

  it("keeps only available or only busy agents, combined with the query", () => {
    expect(
      filterAgents(agents, "pixel", "available").map((agent) => agent.id),
    ).toEqual(["a2"]);
    expect(
      filterAgents(agents, "pixel", "busy").map((agent) => agent.id),
    ).toEqual(["a3"]);
  });

  it("matches handles and ignores surrounding spaces", () => {
    expect(filterAgents(agents, " min ").map((agent) => agent.id)).toEqual([
      "a1",
    ]);
  });

  it("returns nothing when no name or handle matches", () => {
    expect(filterAgents(agents, "zzz")).toEqual([]);
  });
});
