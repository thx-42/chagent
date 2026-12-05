import {
  outputsOf,
  type WorkflowGraph,
  workflowAncestors,
} from "@chagent/shared";

export type UpstreamField = { node: string; field: string };

/**
 * The fields left by the nodes that run before `nodeId`, in graph order.
 * The node itself, its descendants and anything downstream are left out.
 */
export function upstreamFields(
  graph: WorkflowGraph,
  nodeId: string,
): UpstreamField[] {
  const before = workflowAncestors(graph)?.get(nodeId);
  if (before === undefined) return [];
  return graph.nodes
    .filter((node) => before.has(node.id))
    .flatMap((node) =>
      outputsOf(node).map((field) => ({ node: node.id, field })),
    );
}
