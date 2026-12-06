import { type WorkflowGraph, workflowGraphSchema } from "@chagent/shared";
import type { Connection, Edge, NodeChange } from "@xyflow/react";
import { describe, expect, test } from "vitest";
import { applyConnection, applyDeletions, applyMoves } from "./flow-changes.ts";
import { addNode } from "./graph-edit.ts";
import { newNode } from "./node-defaults.ts";

const source = {
  nodes: [
    { id: "manual", type: "manual", config: {}, position: { x: 0, y: 0 } },
    {
      id: "bash",
      type: "bash",
      config: { computer: "minou", script: "echo hi", timeoutSeconds: 60 },
      position: { x: 120, y: 0 },
    },
    {
      id: "message",
      type: "message",
      config: {
        agent: "minou",
        destination: { kind: "dm", human: "teo" },
        text: "All clear.",
      },
      position: { x: 240, y: 0 },
    },
  ],
  edges: [
    { from: "manual", to: "bash" },
    { from: "bash", to: "message" },
  ],
  comments: [{ id: "c1", text: "Keep it short.", position: { x: 0, y: 200 } }],
  groups: [{ id: "g1", label: "Bundle", nodes: ["bash", "message"] }],
  drawings: [],
};

function makeGraph(): WorkflowGraph {
  return workflowGraphSchema.parse(source);
}

const connection: Connection = {
  source: "check",
  target: "message",
  sourceHandle: null,
  targetHandle: null,
};

const link: Edge = {
  id: "edge:bash:message:",
  source: "bash",
  target: "message",
};

describe("applyMoves", () => {
  test("keeps the ids of a dragged node and comment, without their prefix", () => {
    const changes: NodeChange[] = [
      { id: "bash", type: "position", position: { x: 10, y: 20 } },
      {
        id: "comment:c1",
        type: "position",
        position: { x: 30, y: 40 },
      },
    ];

    const next = applyMoves(makeGraph(), changes);

    expect(next.nodes.find((node) => node.id === "bash")?.position).toEqual({
      x: 10,
      y: 20,
    });
    expect(next.comments.find((item) => item.id === "c1")?.position).toEqual({
      x: 30,
      y: 40,
    });
  });

  test("leaves the graph alone while a drag is still running", () => {
    const graph = makeGraph();
    const next = applyMoves(graph, [
      {
        id: "bash",
        type: "position",
        position: { x: 1, y: 2 },
        dragging: true,
      },
    ]);

    expect(next).toEqual(graph);
  });
});

test("removes a node, a comment, a group and a link together", () => {
  const changes: NodeChange[] = [
    { id: "message", type: "remove" },
    { id: "comment:c1", type: "remove" },
    { id: "group:g1", type: "remove" },
  ];

  const next = applyDeletions(makeGraph(), changes, [link]);

  expect(next.nodes.map((node) => node.id)).toEqual(["manual", "bash"]);
  expect(next.edges).toEqual([{ from: "manual", to: "bash" }]);
  expect(next.comments).toEqual([]);
  expect(next.groups).toEqual([]);
});

test("gives an if link yes, then no", () => {
  const check = newNode("if", {
    id: "check",
    position: { x: 120, y: 120 },
    agent: "minou",
    human: "teo",
  });
  const yes = applyConnection(addNode(makeGraph(), check), connection);
  const no = applyConnection(yes, connection);

  const branches = no.edges
    .filter((edge) => edge.from === "check" && edge.to === "message")
    .map((edge) => edge.branch);
  expect(branches).toEqual(["yes", "no"]);
});

test("follows the if handle the link was drawn from", () => {
  const check = newNode("if", {
    id: "check",
    position: { x: 120, y: 120 },
    agent: "minou",
    human: "teo",
  });
  const next = applyConnection(addNode(makeGraph(), check), {
    ...connection,
    sourceHandle: "no",
  });

  expect(next.edges.filter((edge) => edge.from === "check")).toEqual([
    { from: "check", to: "message", branch: "no" },
  ]);
});
