import type { McpServer } from "@chagent/shared";
import { expect, test } from "vitest";
import type { McpRunTool } from "./mcp-catalog.ts";
import { findTools, mcpSpecs, searchAbove, zodShape } from "./mcp-specs.ts";

const server: McpServer = {
  id: "s",
  name: "git",
  title: "Git",
  config: { kind: "remote", url: "https://example.test/mcp", headers: {} },
};

function tool(name: string, description: string): McpRunTool {
  return {
    name: `git__${name}`,
    server,
    tool: {
      name,
      description,
      readOnly: false,
      inputSchema: { type: "object", properties: {} },
    },
  };
}

const many = [
  tool("list_issues", "Lists the open issues of a repository."),
  ...Array.from({ length: searchAbove }, (_, i) => tool(`other_${i}`, "x")),
];

test("above the limit, gives a search instead of every tool", () => {
  expect(Object.keys(mcpSpecs(many.slice(1), "fr"))).toHaveLength(searchAbove);
  expect(Object.keys(mcpSpecs(many, "fr"))).toEqual([
    "find_tools",
    "call_found_tool",
  ]);
  // The servers hidden behind the search are named: the agent has them.
  expect(mcpSpecs(many, "fr").find_tools?.description).toContain(
    "Tu as déjà accès à : Git.",
  );
});

test("finds a tool by words, with its arguments", () => {
  const answer = findTools(many, { query: "open issues" }, "fr");
  expect(JSON.parse(answer)).toMatchObject([
    { name: "git__list_issues", inputSchema: { type: "object" } },
  ]);
  expect(findTools(many, { query: "calendrier" }, "fr")).toContain("git");
});

test("gives the Claude SDK each argument, optional unless required", () => {
  const shape = zodShape({
    type: "object",
    properties: { owner: { type: "string" }, limit: { type: "integer" } },
    required: ["owner"],
  });
  expect(shape["owner"]?.safeParse(undefined).success).toBe(false);
  expect(shape["limit"]?.safeParse(undefined).success).toBe(true);
  expect(shape["limit"]?.safeParse("ten").success).toBe(false);
});
