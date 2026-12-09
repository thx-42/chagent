import type { WorkflowGraph } from "@chagent/shared";
import type { Connection, Edge, NodeChange } from "@xyflow/react";
import { connect, disconnect, moveItems, removeItems } from "./graph-edit.ts";

const COMMENT_PREFIX = "comment:";
const GROUP_PREFIX = "group:";

/** The graph id behind a React Flow node id. */
export function graphId(flowId: string): string {
  if (flowId.startsWith(COMMENT_PREFIX)) {
    return flowId.slice(COMMENT_PREFIX.length);
  }
  if (flowId.startsWith(GROUP_PREFIX)) return flowId.slice(GROUP_PREFIX.length);
  return flowId;
}

/** Where each finished drag puts a node or comment; running drags are kept out. */
export function movedItems(
  changes: Iterable<NodeChange>,
): Record<string, { x: number; y: number }> {
  const moves: Record<string, { x: number; y: number }> = {};
  for (const change of changes) {
    if (change.type !== "position") continue;
    if (change.dragging === true || change.position === undefined) continue;
    moves[graphId(change.id)] = {
      x: change.position.x,
      y: change.position.y,
    };
  }
  return moves;
}

/** The same graph with every finished drag applied. */
export function applyMoves(
  graph: WorkflowGraph,
  changes: Iterable<NodeChange>,
): WorkflowGraph {
  return moveItems(graph, movedItems(changes));
}

/** The graph ids of the nodes, comments, groups and drawings the changes remove. */
export function removedIds(changes: Iterable<NodeChange>): string[] {
  const ids: string[] = [];
  for (const change of changes) {
    if (change.type === "remove") ids.push(graphId(change.id));
  }
  return ids;
}

/** The graph without the named flow ids and the deleted links. */
export function deleteItems(
  graph: WorkflowGraph,
  flowIds: Iterable<string>,
  deletedEdges: readonly Edge[] = [],
): WorkflowGraph {
  const withoutLinks = deletedEdges.reduce(
    (current, edge) =>
      disconnect(current, { from: edge.source, to: edge.target }),
    graph,
  );
  return removeItems(withoutLinks, [...flowIds].map(graphId));
}

/** The graph after a selection removal: nodes, comments, groups and links. */
export function applyDeletions(
  graph: WorkflowGraph,
  nodeChanges: Iterable<NodeChange>,
  deletedEdges: readonly Edge[],
): WorkflowGraph {
  return deleteItems(graph, removedIds(nodeChanges), deletedEdges);
}

/** The same graph with the link pulled from one handle to another. */
export function applyConnection(
  graph: WorkflowGraph,
  connection: Connection,
): WorkflowGraph {
  const { sourceHandle } = connection;
  const branch =
    sourceHandle === "yes" || sourceHandle === "no" ? sourceHandle : undefined;
  return connect(graph, {
    from: connection.source,
    to: connection.target,
    ...(branch ? { branch } : {}),
  });
}
