import {
  type WorkflowGraph,
  type WorkflowNode,
  workflowGraphSchema,
} from "@felis/shared";
import { type GraphIssue, graphIssue } from "./graph-issue-keys.ts";

export type { GraphIssue, GraphIssueKey } from "./graph-issue-keys.ts";

type Move = { x: number; y: number };
type Link = { from: string; to: string; branch?: "yes" | "no" };
type NodeChange = { config?: unknown; label?: string | undefined };
type Point = readonly [number, number];
type CommentInput = { text: string; position?: Move };

/** The ids of every annotation; they stay distinct from each other. */
function annotationIds(graph: WorkflowGraph): Set<string> {
  return new Set([
    ...graph.comments.map((comment) => comment.id),
    ...graph.groups.map((group) => group.id),
    ...graph.drawings.map((drawing) => drawing.id),
  ]);
}

/** A free annotation id: "note", "note_2", "note_3"… */
function freeAnnotationId(graph: WorkflowGraph, base: string): string {
  const taken = annotationIds(graph);
  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

/** The same graph with one more comment, unless its text is blank. */
export function addComment(
  graph: WorkflowGraph,
  input: CommentInput,
): WorkflowGraph {
  const text = input.text.trim().slice(0, 2000);
  if (text === "" || graph.comments.length >= 50) return graph;

  return {
    ...graph,
    comments: [
      ...graph.comments,
      {
        id: freeAnnotationId(graph, "note"),
        text,
        ...(input.position ? { position: input.position } : {}),
      },
    ],
  };
}

/** The same graph with one comment's text changed; an emptied one goes. */
export function editComment(
  graph: WorkflowGraph,
  id: string,
  text: string,
): WorkflowGraph {
  const comment = graph.comments.find((item) => item.id === id);
  if (comment === undefined) return graph;

  const next = text.trim().slice(0, 2000);
  if (next === "") {
    return {
      ...graph,
      comments: graph.comments.filter((item) => item.id !== id),
    };
  }
  return {
    ...graph,
    comments: graph.comments.map((item) =>
      item.id === id ? { ...item, text: next } : item,
    ),
  };
}

/** The same graph with one more drawing; short ones are ignored. */
export function addDrawing(
  graph: WorkflowGraph,
  points: readonly Point[],
): WorkflowGraph {
  if (graph.drawings.length >= 50) return graph;

  const rounded = points
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .map(([x, y]) => [Math.round(x), Math.round(y)] as [number, number])
    .slice(0, 2000);
  if (rounded.length < 2) return graph;

  return {
    ...graph,
    drawings: [
      ...graph.drawings,
      { id: freeAnnotationId(graph, "ink"), points: rounded },
    ],
  };
}

/** The same graph with these nodes in a new group, out of their old ones. */
export function groupNodes(
  graph: WorkflowGraph,
  nodeIds: readonly string[],
  label: string,
): WorkflowGraph {
  const known = new Set(graph.nodes.map((node) => node.id));
  const members = [...new Set(nodeIds)].filter((id) => known.has(id));
  const text = label.trim().slice(0, 80);
  if (members.length === 0 || text === "" || graph.groups.length >= 20) {
    return graph;
  }

  const moved = new Set(members);
  const groups = graph.groups
    .map((group) => ({
      ...group,
      nodes: group.nodes.filter((id) => !moved.has(id)),
    }))
    .filter((group) => group.nodes.length > 0);

  return {
    ...graph,
    groups: [
      ...groups,
      { id: freeAnnotationId(graph, "group"), label: text, nodes: members },
    ],
  };
}

/** The same graph with one group's label changed. */
export function renameGroup(
  graph: WorkflowGraph,
  id: string,
  label: string,
): WorkflowGraph {
  const text = label.trim().slice(0, 80);
  if (text === "" || !graph.groups.some((group) => group.id === id)) {
    return graph;
  }
  return {
    ...graph,
    groups: graph.groups.map((group) =>
      group.id === id ? { ...group, label: text } : group,
    ),
  };
}

/** The same graph with one more node. */
export function addNode(
  graph: WorkflowGraph,
  node: WorkflowNode,
): WorkflowGraph {
  return { ...graph, nodes: [...graph.nodes, node] };
}

/** The same graph with nodes and comments placed at their new positions. */
export function moveItems(
  graph: WorkflowGraph,
  moves: Record<string, Move>,
): WorkflowGraph {
  const nodes = graph.nodes.map((node) => {
    const move = moves[node.id];
    return move ? { ...node, position: { x: move.x, y: move.y } } : node;
  });
  const comments = graph.comments.map((comment) => {
    const move = moves[comment.id];
    return move ? { ...comment, position: { x: move.x, y: move.y } } : comment;
  });
  return { ...graph, nodes, comments };
}

/** The branch a new link needs: written, or the first free one after an if. */
function branchOf(graph: WorkflowGraph, link: Link): "yes" | "no" | undefined {
  const source = graph.nodes.find((node) => node.id === link.from);
  if (source?.type !== "if") return undefined;
  if (link.branch) return link.branch;
  const taken = graph.edges.some(
    (edge) => edge.from === link.from && edge.branch === "yes",
  );
  return taken ? "no" : "yes";
}

/** The same graph with a link added, unless that exact link is already there. */
export function connect(graph: WorkflowGraph, link: Link): WorkflowGraph {
  const branch = branchOf(graph, link);
  const duplicate = graph.edges.some(
    (edge) =>
      edge.from === link.from && edge.to === link.to && edge.branch === branch,
  );
  if (duplicate) return { ...graph };

  const edge = branch
    ? { from: link.from, to: link.to, branch }
    : { from: link.from, to: link.to };
  return { ...graph, edges: [...graph.edges, edge] };
}

/** The same graph without every link from `from` to `to`. */
export function disconnect(graph: WorkflowGraph, link: Link): WorkflowGraph {
  return {
    ...graph,
    edges: graph.edges.filter(
      (edge) => edge.from !== link.from || edge.to !== link.to,
    ),
  };
}

/** The same graph without the named nodes, comments, groups and drawings. */
export function removeItems(
  graph: WorkflowGraph,
  ids: readonly string[],
): WorkflowGraph {
  const removed = new Set(ids);
  const groups = graph.groups
    .filter((group) => !removed.has(group.id))
    .map((group) => ({
      ...group,
      nodes: group.nodes.filter((id) => !removed.has(id)),
    }))
    .filter((group) => group.nodes.length > 0);

  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !removed.has(node.id)),
    edges: graph.edges.filter(
      (edge) => !removed.has(edge.from) && !removed.has(edge.to),
    ),
    comments: graph.comments.filter((comment) => !removed.has(comment.id)),
    groups,
    drawings: graph.drawings.filter((drawing) => !removed.has(drawing.id)),
  };
}

/** One node, its config and label changed only where `change` says so. */
function changed(node: WorkflowNode, change: NodeChange): WorkflowNode {
  let next = node;
  if ("config" in change) {
    next = { ...next, config: change.config } as WorkflowNode;
  }
  if ("label" in change) {
    if (change.label === undefined) {
      const without = { ...next };
      delete without.label;
      next = without;
    } else {
      next = { ...next, label: change.label };
    }
  }
  return next;
}

/** The same graph with one node's config and/or label replaced. */
export function updateNode(
  graph: WorkflowGraph,
  id: string,
  change: NodeChange,
): WorkflowGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === id ? changed(node, change) : node,
    ),
  };
}

/** Every rule the graph breaks, as keys for the catalog; empty when valid. */
export function graphIssues(graph: WorkflowGraph): GraphIssue[] {
  const result = workflowGraphSchema.safeParse(graph);
  if (result.success) return [];
  return result.error.issues.map((issue) => graphIssue(issue.message));
}
