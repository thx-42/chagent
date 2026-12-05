import { saveWorkflowSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { blankWorkflow } from "./new-workflow.tsx";

test("a new workflow is one the server accepts, switched off", () => {
  const saved = saveWorkflowSchema.parse(blankWorkflow("  Veille  "));
  expect(saved).toMatchObject({ name: "Veille", active: false });
  expect(saved.graph.nodes.map((node) => node.type)).toEqual(["manual"]);
});
