import {
  type WorkflowGraph,
  type WorkflowNode,
  workflowGraphSchema,
} from "@chagent/shared";

type Move = { x: number; y: number };
type Link = { from: string; to: string; branch?: "yes" | "no" };
type NodeChange = { config?: unknown; label?: string | undefined };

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

/** Every rule the graph breaks, as readable lines; empty when it is valid. */
export function graphIssues(graph: WorkflowGraph): string[] {
  const result = workflowGraphSchema.safeParse(graph);
  if (result.success) return [];
  return result.error.issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}
