import {
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowNodeType,
  workflowGraphSchema,
  workflowNodeSchema,
} from "@chagent/shared";
import { describe, expect, test } from "vitest";
import {
  addNode,
  connect,
  disconnect,
  graphIssues,
  moveItems,
  removeItems,
  updateNode,
} from "./graph-edit.ts";
import { freeNodeId, newNode } from "./node-defaults.ts";

const source = {
  nodes: [
    { id: "manual", type: "manual", config: {}, position: { x: 0, y: 0 } },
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
  edges: [{ from: "manual", to: "message" }],
  comments: [
    { id: "note", text: "Keep it short.", position: { x: 0, y: 200 } },
  ],
  groups: [{ id: "bundle", label: "Bundle", nodes: ["message"] }],
  drawings: [
    {
      id: "draw",
      points: [
        [0, 0],
        [10, 10],
      ],
    },
  ],
};

function makeGraph(): WorkflowGraph {
  return workflowGraphSchema.parse(source);
}

function bashNode(id = "bash"): WorkflowNode {
  return newNode("bash", {
    id,
    position: { x: 120, y: 0 },
    agent: "minou",
    human: "teo",
  });
}

const messageConfig = {
  agent: "minou",
  destination: { kind: "dm", human: "teo" },
  text: "Changed.",
};

test("adds a bash between the trigger and the message", () => {
  const graph = makeGraph();
  const withoutLink = disconnect(graph, { from: "manual", to: "message" });
  const withNode = addNode(withoutLink, bashNode());
  const linked = connect(connect(withNode, { from: "manual", to: "bash" }), {
    from: "bash",
    to: "message",
  });

  expect(linked.nodes.map((node) => node.id)).toContain("bash");
  expect(graphIssues(linked)).toEqual([]);
});

test("names a free node id after its type", () => {
  const graph = addNode(makeGraph(), bashNode("bash"));
  expect(freeNodeId(graph, "bash")).toBe("bash_2");
  expect(freeNodeId(addNode(graph, bashNode("bash_2")), "bash")).toBe("bash_3");
  expect(freeNodeId(makeGraph(), "bash")).toBe("bash");
});

test("gives an if link yes then no", () => {
  const check = newNode("if", {
    id: "check",
    position: { x: 120, y: 0 },
    agent: "minou",
    human: "teo",
  });
  const yes = connect(addNode(makeGraph(), check), {
    from: "check",
    to: "message",
  });
  const no = connect(yes, { from: "check", to: "message" });

  const branches = no.edges
    .filter((edge) => edge.from === "check" && edge.to === "message")
    .map((edge) => edge.branch);
  expect(branches).toEqual(["yes", "no"]);
});

test("does not add the same link twice", () => {
  const graph = addNode(makeGraph(), bashNode());
  const once = connect(graph, { from: "bash", to: "message" });
  const twice = connect(once, { from: "bash", to: "message" });

  const links = twice.edges.filter(
    (edge) => edge.from === "bash" && edge.to === "message",
  );
  expect(links).toHaveLength(1);
});

test("reports a loop made by a link", () => {
  const looped = connect(makeGraph(), { from: "message", to: "manual" });
  expect(graphIssues(looped)).toContain(
    "Links may not loop back to an earlier node.",
  );
});

test("removes a grouped node, its links and its emptied group", () => {
  const next = removeItems(makeGraph(), ["message"]);

  expect(next.nodes.map((node) => node.id)).toEqual(["manual"]);
  expect(next.edges).toEqual([]);
  expect(next.groups).toEqual([]);
});

test("removes comments, groups and drawings by id", () => {
  const next = removeItems(makeGraph(), ["note", "bundle", "draw"]);

  expect(next.comments).toEqual([]);
  expect(next.groups).toEqual([]);
  expect(next.drawings).toEqual([]);
});

test("moves a node and a comment", () => {
  const next = moveItems(makeGraph(), {
    manual: { x: 10, y: 20 },
    note: { x: 30, y: 40 },
  });

  expect(next.nodes.find((node) => node.id === "manual")?.position).toEqual({
    x: 10,
    y: 20,
  });
  expect(next.comments.find((item) => item.id === "note")?.position).toEqual({
    x: 30,
    y: 40,
  });
});

test("updates a node config and label", () => {
  const next = updateNode(makeGraph(), "message", { config: messageConfig });
  expect(next.nodes.find((node) => node.id === "message")?.config).toEqual(
    messageConfig,
  );

  const labelled = updateNode(next, "message", { label: "Report" });
  expect(labelled.nodes.find((node) => node.id === "message")?.label).toBe(
    "Report",
  );

  const cleared = updateNode(labelled, "message", { label: undefined });
  expect(
    cleared.nodes.find((node) => node.id === "message")?.label,
  ).toBeUndefined();
});

test("never mutates its argument", () => {
  const graph = makeGraph();
  const before = structuredClone(graph);

  addNode(graph, bashNode());
  moveItems(graph, { manual: { x: 1, y: 2 }, note: { x: 3, y: 4 } });
  connect(graph, { from: "manual", to: "message" });
  disconnect(graph, { from: "manual", to: "message" });
  removeItems(graph, ["message"]);
  updateNode(graph, "message", { config: messageConfig, label: "Report" });
  graphIssues(graph);

  expect(graph).toEqual(before);
});

const nodeTypes: readonly WorkflowNodeType[] = [
  "schedule",
  "mail",
  "webhook",
  "calendar",
  "manual",
  "bash",
  "http",
  "mcp",
  "read_file",
  "if",
  "wait",
  "agent",
  "quarantine",
  "message",
  "notify",
  "calendar_event",
];

describe("newNode", () => {
  test.each(nodeTypes)("%s passes the node schema", (type) => {
    const node = newNode(type, {
      id: `node_${type}`,
      position: { x: 12, y: 34 },
      agent: "minou",
      human: "teo",
    });

    expect(workflowNodeSchema.safeParse(node).success).toBe(true);
    expect(node.position).toEqual({ x: 12, y: 34 });
  });

  test("uses sensor_1 and a dm to the human", () => {
    const input = {
      id: "mail",
      position: { x: 0, y: 0 },
      agent: "minou",
      human: "teo",
    };
    const mail = newNode("mail", input);
    const message = newNode("message", { ...input, id: "message" });

    expect(mail.type === "mail" ? mail.config.sensor : undefined).toBe(
      "sensor_1",
    );
    expect(
      message.type === "message" && message.config.destination.kind === "dm"
        ? message.config.destination.human
        : undefined,
    ).toBe("teo");
  });
});
