import { workflowRunSchema } from "@chagent/shared";
import { describe, expect, test } from "vitest";
import { cellOf, excerptOf } from "./run-cells.ts";

const at = "2026-12-05T10:00:00.000Z";

const run = workflowRunSchema.parse({
  id: "run",
  triggerNodeId: "start",
  status: "done",
  error: null,
  startedAt: at,
  endedAt: at,
  steps: [
    {
      nodeId: "reply",
      status: "done",
      output: { reply: "Tout va bien", output: "autre" },
      error: null,
      startedAt: at,
      endedAt: at,
    },
    {
      nodeId: "output",
      status: "done",
      output: { output: "La sortie" },
      error: null,
      startedAt: at,
      endedAt: at,
    },
    {
      nodeId: "first",
      status: "done",
      output: { premier: "Le premier champ", second: "Un autre" },
      error: null,
      startedAt: at,
      endedAt: at,
    },
    {
      nodeId: "failed",
      status: "failed",
      output: { reply: "Ignoré" },
      error: "Le serveur ne répond pas",
      startedAt: at,
      endedAt: at,
    },
    {
      nodeId: "long",
      status: "done",
      output: { reply: "a".repeat(80) },
      error: null,
      startedAt: at,
      endedAt: at,
    },
  ],
});

describe("cellOf", () => {
  test("prefers the reply, then output, then the first field", () => {
    expect(cellOf(run, "reply").excerpt).toBe("Tout va bien");
    expect(cellOf(run, "output").excerpt).toBe("La sortie");
    expect(cellOf(run, "first").excerpt).toBe("Le premier champ");
  });

  test("keeps the step status", () => {
    expect(cellOf(run, "failed")).toEqual({
      status: "failed",
      excerpt: "Le serveur ne répond pas",
    });
  });

  test("lets the error win over the output", () => {
    expect(cellOf(run, "failed").excerpt).toBe("Le serveur ne répond pas");
  });

  test("cuts the excerpt at 60 characters", () => {
    const excerpt = cellOf(run, "long").excerpt;
    expect(excerpt).toHaveLength(60);
  });

  test("leaves a cell empty when the node did not run", () => {
    expect(cellOf(run, "ghost")).toEqual({ status: null, excerpt: "" });
  });
});

test("excerptOf keeps one line", () => {
  const step = run.steps[0];
  if (step === undefined) throw new Error("missing step");
  expect(excerptOf({ ...step, output: { reply: "a\n  b" } })).toBe("a b");
});
