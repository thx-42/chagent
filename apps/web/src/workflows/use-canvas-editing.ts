import type { WorkflowGraph } from "@chagent/shared";
import {
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { useEffect, useState } from "react";
import {
  applyConnection,
  applyMoves,
  deleteItems,
  movedItems,
} from "./flow-changes.ts";
import { type FlowData, graphToFlow, type StepState } from "./flow-model.ts";

type FlowNode = Node<FlowData>;

/** The React Flow props that turn the canvas from a preview into an editor. */
export type CanvasEditing = {
  nodesDraggable: boolean;
  nodesConnectable: boolean;
  elementsSelectable: boolean;
  deleteKeyCode: string[] | null;
  onNodesChange?: (changes: NodeChangeset<FlowNode>) => void;
  onEdgesChange?: (changes: EdgeChangeset<Edge>) => void;
  onDelete?: (deleted: { nodes: FlowNode[]; edges: Edge[] }) => void;
  onConnect?: (connection: Connection) => void;
};

/** Selected ids survive a graph refresh, so a saved drag keeps its selection. */
function keepSelection<T extends { id: string; selected?: boolean }>(
  next: T[],
  current: readonly T[],
): T[] {
  const selected = new Set(
    current.filter((item) => item.selected).map((item) => item.id),
  );
  if (selected.size === 0) return next;
  return next.map((item) =>
    selected.has(item.id) ? { ...item, selected: true } : item,
  );
}

function editingProps(
  editable: boolean,
  handlers: Pick<
    CanvasEditing,
    "onNodesChange" | "onEdgesChange" | "onDelete" | "onConnect"
  >,
): CanvasEditing {
  const flags = {
    nodesDraggable: editable,
    nodesConnectable: editable,
    elementsSelectable: editable,
    deleteKeyCode: editable ? ["Backspace", "Delete"] : null,
  };
  return editable ? { ...flags, ...handlers } : flags;
}

/** The flow on screen and the handlers that write edits back into the graph. */
export function useCanvasEditing(
  graph: WorkflowGraph,
  states: Record<string, StepState> | undefined,
  onChange: ((graph: WorkflowGraph) => void) | undefined,
): {
  flow: { nodes: FlowNode[]; edges: Edge[] };
  editing: CanvasEditing;
} {
  const editable = onChange !== undefined;
  const initial = useState(() => graphToFlow(graph, states))[0];
  const [nodes, setNodes, applyNodes] = useNodesState<FlowNode>(initial.nodes);
  const [edges, setEdges, applyEdges] = useEdgesState<Edge>(initial.edges);

  useEffect(() => {
    const next = graphToFlow(graph, states);
    setNodes((current) => keepSelection(next.nodes, current));
    setEdges((current) => keepSelection(next.edges, current));
  }, [graph, states, setNodes, setEdges]);

  function changeNodes(changes: NodeChangeset<FlowNode>): void {
    applyNodes(changes);
    if (onChange === undefined) return;
    const list = [...changes];
    // `onDelete` turns removals into graph changes, together with their links.
    if (list.some((change) => change.type === "remove")) return;
    if (Object.keys(movedItems(list)).length > 0) {
      onChange(applyMoves(graph, list));
    }
  }

  function changeEdges(changes: EdgeChangeset<Edge>): void {
    applyEdges(changes);
  }

  function deleteSelection(deleted: {
    nodes: FlowNode[];
    edges: Edge[];
  }): void {
    if (onChange === undefined) return;
    onChange(
      deleteItems(
        graph,
        deleted.nodes.map((node) => node.id),
        deleted.edges,
      ),
    );
  }

  function connectHandles(connection: Connection): void {
    onChange?.(applyConnection(graph, connection));
  }

  return {
    flow: { nodes, edges },
    editing: editingProps(editable, {
      onNodesChange: changeNodes,
      onEdgesChange: changeEdges,
      onDelete: deleteSelection,
      onConnect: connectHandles,
    }),
  };
}
