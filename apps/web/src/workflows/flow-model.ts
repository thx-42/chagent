import type { WorkflowGraph, WorkflowNode } from "@chagent/shared";
import type { Edge, Node } from "@xyflow/react";

export type NodeFamily = "trigger" | "action" | "logic" | "ai" | "output";

export function familyOf(type: WorkflowNode["type"]): NodeFamily {
  switch (type) {
    case "schedule":
    case "mail":
    case "webhook":
    case "calendar":
    case "manual":
      return "trigger";
    case "bash":
    case "http":
    case "mcp":
    case "read_file":
      return "action";
    case "if":
    case "wait":
      return "logic";
    case "agent":
    case "quarantine":
      return "ai";
    case "message":
    case "notify":
    case "calendar_event":
      return "output";
  }
}

export type StepState = "running" | "done" | "skipped" | "failed";

export type FlowData =
  | { kind: "step"; node: WorkflowNode; state?: StepState }
  | { kind: "comment"; text: string; author?: string }
  | { kind: "group"; label: string };

const COLUMN = 240;
const ROW = 140;
const ORIGIN = 40;
const NODE_WIDTH = 180;
const NODE_HEIGHT = 96;
const COMMENT_WIDTH = 176;
const COMMENT_GAP = 16;
const GROUP_MARGIN = 24;
const GROUP_TOP = 40;
const COMMENT_TOP = 48;

type Point = { x: number; y: number };

/** For each node, the longest chain of links that leads to it. */
function topologicalDepths(graph: WorkflowGraph): Map<string, number> {
  const parents = new Map(graph.nodes.map((node) => [node.id, [] as string[]]));
  for (const edge of graph.edges) parents.get(edge.to)?.push(edge.from);

  const depths = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const known = depths.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const above = parents.get(id) ?? [];
    const depth = above.length === 0 ? 0 : Math.max(...above.map(depthOf)) + 1;
    visiting.delete(id);
    depths.set(id, depth);
    return depth;
  };

  for (const node of graph.nodes) depthOf(node.id);
  return depths;
}

/** Positions, given ones kept as-is and the others laid out left to right. */
function layoutNodes(graph: WorkflowGraph): Map<string, Point> {
  const depths = topologicalDepths(graph);
  const rows = new Map<number, number>();
  const positions = new Map<string, Point>();

  for (const node of graph.nodes) {
    if (node.position) {
      positions.set(node.id, node.position);
      continue;
    }
    const depth = depths.get(node.id) ?? 0;
    const row = rows.get(depth) ?? 0;
    rows.set(depth, row + 1);
    positions.set(node.id, {
      x: ORIGIN + depth * COLUMN,
      y: ORIGIN + row * ROW,
    });
  }

  return positions;
}

type Box = Point & { width: number; height: number };

function groupBox(
  nodes: readonly string[],
  positions: ReadonlyMap<string, Point>,
): Box | undefined {
  const points = nodes
    .map((id) => positions.get(id))
    .filter((point): point is Point => point !== undefined);
  if (points.length === 0) return undefined;

  const left = Math.min(...points.map((point) => point.x));
  const right = Math.max(...points.map((point) => point.x + NODE_WIDTH));
  const top = Math.min(...points.map((point) => point.y));
  const bottom = Math.max(...points.map((point) => point.y + NODE_HEIGHT));

  return {
    x: left - GROUP_MARGIN,
    y: top - GROUP_TOP,
    width: right - left + GROUP_MARGIN * 2,
    height: bottom - top + GROUP_TOP + GROUP_MARGIN,
  };
}

/** Comments without a position sit in a row under the lowest node. */
function commentPositions(
  graph: WorkflowGraph,
  positions: ReadonlyMap<string, Point>,
): Map<string, Point> {
  const lowest = Math.max(
    ...graph.nodes.map(
      (node) => (positions.get(node.id)?.y ?? 0) + NODE_HEIGHT,
    ),
  );
  const result = new Map<string, Point>();
  let column = 0;

  for (const comment of graph.comments) {
    if (comment.position) {
      result.set(comment.id, comment.position);
      continue;
    }
    result.set(comment.id, {
      x: ORIGIN + column * (COMMENT_WIDTH + COMMENT_GAP),
      y: lowest + COMMENT_TOP,
    });
    column += 1;
  }

  return result;
}

function groupNodes(
  graph: WorkflowGraph,
  positions: ReadonlyMap<string, Point>,
): Node<FlowData>[] {
  return graph.groups.flatMap((group) => {
    const box = groupBox(group.nodes, positions);
    if (!box) return [];
    return [
      {
        id: `group:${group.id}`,
        type: "group" as const,
        position: { x: box.x, y: box.y },
        data: { kind: "group" as const, label: group.label },
        style: {
          width: box.width,
          height: box.height,
          pointerEvents: "none",
        },
        draggable: false,
        selectable: false,
        zIndex: 0,
      },
    ];
  });
}

function stepNodes(
  graph: WorkflowGraph,
  positions: ReadonlyMap<string, Point>,
  states?: Record<string, StepState>,
): Node<FlowData>[] {
  return graph.nodes.map((node) => {
    const state = states?.[node.id];
    return {
      id: node.id,
      type: "step" as const,
      position: positions.get(node.id) ?? { x: 0, y: 0 },
      data: { kind: "step" as const, node, ...(state ? { state } : {}) },
      style: { width: NODE_WIDTH },
      zIndex: 1,
    };
  });
}

function commentNodes(
  graph: WorkflowGraph,
  positions: ReadonlyMap<string, Point>,
): Node<FlowData>[] {
  const placed = commentPositions(graph, positions);
  return graph.comments.map((comment) => ({
    id: `comment:${comment.id}`,
    type: "comment" as const,
    position: placed.get(comment.id) ?? { x: 0, y: 0 },
    data: {
      kind: "comment" as const,
      text: comment.text,
      ...(comment.author ? { author: comment.author } : {}),
    },
    style: { width: COMMENT_WIDTH },
    zIndex: 1,
  }));
}

function flowEdges(graph: WorkflowGraph): Edge[] {
  return graph.edges.map((edge) => ({
    id: `edge:${edge.from}:${edge.to}:${edge.branch ?? ""}`,
    source: edge.from,
    target: edge.to,
    ...(edge.branch
      ? {
          label: edge.branch,
          sourceHandle: edge.branch,
          className: `workflow-edge-${edge.branch}`,
          data: { branch: edge.branch },
        }
      : {}),
  }));
}

export function graphToFlow(
  graph: WorkflowGraph,
  states?: Record<string, StepState>,
): { nodes: Node<FlowData>[]; edges: Edge[] } {
  const positions = layoutNodes(graph);
  return {
    nodes: [
      ...groupNodes(graph, positions),
      ...stepNodes(graph, positions, states),
      ...commentNodes(graph, positions),
    ],
    edges: flowEdges(graph),
  };
}
