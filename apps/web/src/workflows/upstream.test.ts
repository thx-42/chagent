import type { WorkflowGraph, WorkflowNode } from "@chagent/shared";
import { workflowGraphSchema } from "@chagent/shared";
import { describe, expect, test } from "vitest";
import { upstreamFields } from "./upstream.ts";

function graphOf(
  nodes: WorkflowNode[],
  edges: { from: string; to: string }[],
): WorkflowGraph {
  return workflowGraphSchema.parse({ nodes, edges });
}

function chainGraph(): WorkflowGraph {
  return graphOf(
    [
      { id: "manual", type: "manual", config: {} },
      {
        id: "bash",
        type: "bash",
        config: { computer: "minou", script: "echo hi", timeoutSeconds: 60 },
      },
      {
        id: "agent",
        type: "agent",
        config: {
          agent: "minou",
          input: "",
          instructions: "",
          maySkip: true,
          withTools: true,
        },
      },
      {
        id: "message",
        type: "message",
        config: {
          agent: "minou",
          destination: { kind: "dm", human: "teo" },
          text: "Done.",
        },
      },
    ],
    [
      { from: "manual", to: "bash" },
      { from: "bash", to: "agent" },
      { from: "agent", to: "message" },
    ],
  );
}

describe("upstreamFields", () => {
  test("lists every ancestor's fields in graph order", () => {
    expect(upstreamFields(chainGraph(), "message")).toEqual([
      { node: "manual", field: "by" },
      { node: "bash", field: "output" },
      { node: "bash", field: "exit_code" },
      { node: "agent", field: "reply" },
    ]);
  });

  test("leaves out the node itself and its descendants", () => {
    expect(upstreamFields(chainGraph(), "bash")).toEqual([
      { node: "manual", field: "by" },
    ]);
  });

  test("adds the fields a quarantine was asked for", () => {
    const graph = graphOf(
      [
        { id: "mail", type: "mail", config: { sensor: "inbox" } },
        {
          id: "quarantine",
          type: "quarantine",
          config: { agent: "minou", fields: ["vol"] },
        },
        {
          id: "agent",
          type: "agent",
          config: {
            agent: "archiviste",
            input: "",
            instructions: "",
            maySkip: true,
            withTools: true,
          },
        },
      ],
      [
        { from: "mail", to: "quarantine" },
        { from: "quarantine", to: "agent" },
      ],
    );
    expect(upstreamFields(graph, "agent")).toEqual([
      { node: "mail", field: "from" },
      { node: "mail", field: "subject" },
      { node: "mail", field: "content" },
      { node: "quarantine", field: "title" },
      { node: "quarantine", field: "summary" },
      { node: "quarantine", field: "vol" },
    ]);
  });
});
