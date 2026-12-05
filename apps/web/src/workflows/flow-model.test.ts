import { workflowGraphSchema } from "@chagent/shared";
import type { Node } from "@xyflow/react";
import { describe, expect, test } from "vitest";
import { type FlowData, familyOf, graphToFlow } from "./flow-model.ts";

const graph = workflowGraphSchema.parse({
  nodes: [
    { id: "start", type: "manual", config: {} },
    {
      id: "script",
      type: "bash",
      config: { computer: "minou", script: "df -h\nuptime" },
    },
    {
      id: "worker",
      type: "agent",
      config: {
        agent: "minou",
        input: "",
        instructions: "Fais une revue du rapport.",
      },
    },
    {
      id: "check",
      type: "if",
      config: {
        mode: "rule",
        value: "{{ script.output }}",
        operator: "contains",
        expected: "ok",
      },
    },
    {
      id: "out",
      type: "message",
      config: {
        agent: "minou",
        destination: { kind: "dm", human: "teo" },
        text: "Tout va bien.",
      },
    },
    {
      id: "fallback",
      type: "notify",
      config: { human: "teo", title: "Rien à signaler", body: "" },
      position: { x: 900, y: 500 },
    },
  ],
  edges: [
    { from: "start", to: "script" },
    { from: "script", to: "worker" },
    { from: "worker", to: "check" },
    { from: "check", to: "out", branch: "yes" },
    { from: "check", to: "fallback", branch: "no" },
  ],
  comments: [{ id: "note", text: "Regarde la sortie du script." }],
  groups: [{ id: "reading", label: "Lecture", nodes: ["script", "worker"] }],
  drawings: [
    {
      id: "loop",
      points: [
        [10, 10],
        [40, 20],
      ],
    },
  ],
});

function step(nodes: Node<FlowData>[], id: string): Node<FlowData> {
  const found = nodes.find((node) => node.id === id);
  if (!found) throw new Error(`missing node ${id}`);
  return found;
}

describe("graphToFlow", () => {
  const { nodes, edges } = graphToFlow(graph);

  test("lays out nodes without a position from left to right", () => {
    const start = step(nodes, "start");
    const script = step(nodes, "script");
    const worker = step(nodes, "worker");
    expect(start.position.x).toBeLessThan(script.position.x);
    expect(script.position.x).toBeLessThan(worker.position.x);
    expect(script.position.x - start.position.x).toBe(240);
  });

  test("keeps a position that is already set", () => {
    expect(step(nodes, "fallback").position).toEqual({ x: 900, y: 500 });
  });

  test("puts a group around its nodes", () => {
    const group = nodes.find((node) => node.data.kind === "group");
    if (!group) throw new Error("missing group");
    const width = Number(group.style?.width);
    const height = Number(group.style?.height);
    for (const id of ["script", "worker"]) {
      const { x, y } = step(nodes, id).position;
      expect(x).toBeGreaterThanOrEqual(group.position.x);
      expect(y).toBeGreaterThanOrEqual(group.position.y);
      expect(x).toBeLessThanOrEqual(group.position.x + width);
      expect(y).toBeLessThanOrEqual(group.position.y + height);
    }
  });

  test("puts an unplaced comment under the lowest node", () => {
    const comment = nodes.find((node) => node.data.kind === "comment");
    if (!comment) throw new Error("missing comment");
    const lowest = Math.max(
      ...graph.nodes.map((node) => step(nodes, node.id).position.y),
    );
    expect(comment.position.y).toBeGreaterThan(lowest);
  });

  test("keeps the branch on the edge that follows an if", () => {
    const edge = edges.find(
      (candidate) => candidate.source === "check" && candidate.target === "out",
    );
    expect(edge?.data?.branch ?? edge?.label).toBe("yes");
  });
});

test("familyOf groups node types by family", () => {
  expect(familyOf("manual")).toBe("trigger");
  expect(familyOf("agent")).toBe("ai");
  expect(familyOf("message")).toBe("output");
});
