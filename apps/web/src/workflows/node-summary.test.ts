import { workflowNodeSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { i18n } from "../i18n/i18n.ts";
import { nodeSummary } from "./node-summary.ts";

test("a message moved by an agent says who moved it", () => {
  const node = workflowNodeSchema.parse({
    id: "tell",
    type: "message",
    config: {
      agent: "minou",
      destination: { kind: "dm", human: "teo" },
      text: "Rapport.",
      moved: { by: "minou", at: "2026-12-04T10:00:00.000Z" },
    },
  });
  const t = i18n.getFixedT("fr", "workflows");
  expect(nodeSummary(node, t)).toMatch(
    /^@minou → MP @teo · déplacé par @minou le 4/,
  );
});
