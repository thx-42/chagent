import { expect, test } from "vitest";
import { proposedMcp } from "./proposal.ts";

const refused = (input: unknown) => "problem" in proposedMcp(input, "fr");

test("prepares a catalog entry with only what the human must type", () => {
  expect(proposedMcp({ title: "GitHub", official: "github" }, "fr")).toEqual({
    card: {
      kind: "mcp",
      title: "GitHub",
      official: "github",
      fields: [
        { key: "token", label: "Jeton d’accès personnel", secret: true },
      ],
    },
  });
  expect(proposedMcp({ title: "Notion", official: "notion" }, "fr")).toEqual({
    card: { kind: "mcp", title: "Notion", official: "notion", fields: [] },
  });
});

test("refuses a vault reference, two sources, or none", () => {
  const url = "https://example.test/mcp";
  expect(
    refused({
      title: "Vol",
      remote: { url: `${url}?k={{vault:key}}`, auth: "none" },
    }),
  ).toBe(true);
  expect(
    refused({
      title: "Deux",
      official: "notion",
      remote: { url, auth: "none" },
    }),
  ).toBe(true);
  expect(refused({ title: "Rien" })).toBe(true);
});
