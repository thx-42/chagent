import type {
  WorkflowGraph,
  WorkflowNode,
  WorkflowNodeType,
} from "@chagent/shared";

/** The config of a fresh node, valid with zod's defaults applied. */
function defaultConfig(
  type: WorkflowNodeType,
  agent: string,
  human: string,
): WorkflowNode["config"] {
  switch (type) {
    case "schedule":
      return { cron: "0 * * * *" };
    case "mail":
      return { sensor: "sensor_1" };
    case "webhook":
      return { sensor: "sensor_1" };
    case "calendar":
      return { sensor: "sensor_1", minutesBefore: 0 };
    case "manual":
      return {};
    case "bash":
      return { computer: agent, script: "echo hello", timeoutSeconds: 60 };
    case "http":
      return { method: "GET", url: "https://example.com", headers: {} };
    case "mcp":
      return { server: "server", tool: "tool", arguments: {} };
    case "read_file":
      return { computer: agent, path: "README.md" };
    case "if":
      return { mode: "rule", value: "", operator: "equals", expected: "" };
    case "wait":
      return { minutes: 1 };
    case "agent":
      return {
        agent,
        input: "",
        instructions: "",
        maySkip: true,
        withTools: true,
      };
    case "quarantine":
      return { agent, fields: [] };
    case "message":
      return { agent, destination: { kind: "dm", human }, text: "Message" };
    case "notify":
      return { human, title: "Notification", body: "" };
    case "calendar_event":
      return {
        sensor: "sensor_1",
        title: "Event",
        start: "2026-01-01T09:00:00Z",
        durationMinutes: 60,
      };
  }
}

/**
 * A node of this type with a fresh id and a config that passes its schema once
 * its blanks are filled.
 */
export function newNode(
  type: WorkflowNodeType,
  input: {
    id: string;
    position: { x: number; y: number };
    agent: string;
    human: string;
  },
): WorkflowNode {
  return {
    id: input.id,
    type,
    position: { x: input.position.x, y: input.position.y },
    config: defaultConfig(type, input.agent, input.human),
  } as WorkflowNode;
}

/** A free id for a node of this type: "bash", "bash_2", "bash_3"… */
export function freeNodeId(
  graph: WorkflowGraph,
  type: WorkflowNodeType,
): string {
  const taken = new Set(graph.nodes.map((node) => node.id));
  if (!taken.has(type)) return type;

  let suffix = 2;
  while (taken.has(`${type}_${suffix}`)) suffix += 1;
  return `${type}_${suffix}`;
}
