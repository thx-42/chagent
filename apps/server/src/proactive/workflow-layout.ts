import type { WorkflowGraph } from "@chagent/shared";
import dagre from "@dagrejs/dagre";

/** The size of a node in the canvas, as the front draws it. */
const nodeWidth = 220;
const nodeHeight = 84;

/**
 * Gives a position to every node and comment that has none, left to right
 * along the links. Positions already given are kept.
 */
export function laidOut(graph: WorkflowGraph): WorkflowGraph {
  if (graph.nodes.every((node) => node.position)) {
    return withCommentsPlaced(graph);
  }
  const layout = new dagre.graphlib.Graph();
  layout.setGraph({ rankdir: "LR", nodesep: 48, ranksep: 96 });
  layout.setDefaultEdgeLabel(() => ({}));
  for (const node of graph.nodes) {
    layout.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  }
  for (const edge of graph.edges) layout.setEdge(edge.from, edge.to);
  dagre.layout(layout);
  const nodes = graph.nodes.map((node) => {
    if (node.position) return node;
    const { x, y } = layout.node(node.id);
    const position = {
      x: Math.round(x - nodeWidth / 2),
      y: Math.round(y - nodeHeight / 2),
    };
    return { ...node, position };
  });
  return withCommentsPlaced({ ...graph, nodes });
}

/** Comments without a place go in a row under the nodes. */
function withCommentsPlaced(graph: WorkflowGraph): WorkflowGraph {
  const bottom = Math.max(
    0,
    ...graph.nodes.map((node) => (node.position?.y ?? 0) + nodeHeight),
  );
  let column = 0;
  const comments = graph.comments.map((comment) => {
    if (comment.position) return comment;
    const position = { x: column * (nodeWidth + 48), y: bottom + 64 };
    column += 1;
    return { ...comment, position };
  });
  return { ...graph, comments };
}
