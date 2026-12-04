import { expect, test } from "vitest";
import { agentHeaderSchema } from "./agent.ts";
import {
  mcpLocalConfigSchema,
  mcpRemoteConfigSchema,
  mcpServerNameSchema,
} from "./mcp.ts";

const header = {
  handle: "helper",
  provider: "openai",
  model: "gpt-5",
  name: "Helper",
  description: "A helpful agent",
  appearance: { hue: 100, pattern: "solid" },
};

test("a remote server keeps vault references in its headers", () => {
  const config = mcpRemoteConfigSchema.parse({
    kind: "remote",
    url: "https://mcp.linear.app/sse",
    headers: { Authorization: "Bearer {{vault:linear}}" },
  });
  expect(config.headers).toEqual({
    Authorization: "Bearer {{vault:linear}}",
  });
});

test("a remote server only accepts http and https URLs", () => {
  expect(
    mcpRemoteConfigSchema.safeParse({
      kind: "remote",
      url: "file:///etc/passwd",
    }).success,
  ).toBe(false);
});

test("a local server defaults to no arguments and an empty environment", () => {
  const config = mcpLocalConfigSchema.parse({
    kind: "local",
    command: "npx",
  });
  expect(config.args).toEqual([]);
  expect(config.env).toEqual({});
});

test("server names are lowercase", () => {
  expect(mcpServerNameSchema.safeParse("GitHub").success).toBe(false);
});

test("the agent header carries its MCP power zone", () => {
  const parsed = agentHeaderSchema.parse({
    ...header,
    mcp: [{ server: "github", tools: { list_issues: "ask" } }],
  });
  expect(parsed.mcp).toEqual([
    { server: "github", tools: { list_issues: "ask" } },
  ]);
  expect(
    agentHeaderSchema.safeParse({
      ...header,
      mcp: [{ server: "github", scope: "all" }],
    }).success,
  ).toBe(false);
});
