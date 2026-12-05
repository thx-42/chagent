import "@xyflow/react/dist/style.css";
import type { WorkflowGraph, WorkflowNodeType } from "@chagent/shared";
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  ViewportPortal,
} from "@xyflow/react";
import type { TFunction } from "i18next";
import { type JSX, useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { CanvasTools } from "./canvas-tools.tsx";
import type { FlowData, StepState } from "./flow-model.ts";
import { addNode } from "./graph-edit.ts";
import { freeNodeId, newNode } from "./node-defaults.ts";
import type { RoomOption } from "./node-forms.tsx";
import { NodeLibrary } from "./node-library.tsx";
import { SelectedNodePopover } from "./node-popover.tsx";
import { type CanvasEditing, useCanvasEditing } from "./use-canvas-editing.ts";
import { nodeTypes } from "./workflow-node.tsx";
import "./workflow-canvas.css";

type FlowNode = Node<FlowData>;
type ToScreen = (point: { x: number; y: number }) => { x: number; y: number };

function translateEdge(edge: Edge, t: TFunction<"workflows">): Edge {
  const branch = edge.data?.branch;
  if (branch !== "yes" && branch !== "no") return edge;
  return { ...edge, label: t(`branches.${branch}`) };
}

function drawingPath(points: [number, number][]): string {
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");
}

function visibleCenter(element: HTMLElement | null): { x: number; y: number } {
  if (element === null) return { x: 0, y: 0 };
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** The same graph with a fresh node of `type` at `position`. */
function graphWithNode(
  graph: WorkflowGraph,
  type: WorkflowNodeType,
  position: { x: number; y: number },
  agent: string,
  human: string,
): WorkflowGraph {
  return addNode(
    graph,
    newNode(type, {
      id: freeNodeId(graph, type),
      position,
      agent,
      human,
    }),
  );
}

function CanvasFlow({
  nodes,
  edges,
  editing,
  drawings,
  onNodeClick,
}: {
  nodes: FlowNode[];
  edges: Edge[];
  editing: CanvasEditing;
  drawings: WorkflowGraph["drawings"];
  onNodeClick: NodeMouseHandler<FlowNode>;
}): JSX.Element {
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      onNodeClick={onNodeClick}
      {...editing}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={16}
        size={1}
        color="var(--line)"
      />
      <Controls showInteractive={false} />
      <ViewportPortal>
        <svg className="workflow-ink" aria-hidden="true">
          {drawings.map((drawing) => (
            <path key={drawing.id} d={drawingPath(drawing.points)} />
          ))}
        </svg>
      </ViewportPortal>
    </ReactFlow>
  );
}

type CanvasProps = {
  graph: WorkflowGraph;
  states?: Record<string, StepState>;
  className?: string;
  onChange?: ((graph: WorkflowGraph) => void) | undefined;
  agents?: readonly string[] | undefined;
  human?: string | undefined;
  humans?: readonly string[] | undefined;
  rooms?: readonly RoomOption[] | undefined;
};

function EditingControls({
  graph,
  agents,
  human,
  container,
  toFlow,
  onChange,
}: {
  graph: WorkflowGraph;
  agents: readonly string[];
  human: string;
  container: HTMLDivElement | null;
  toFlow: ToScreen;
  onChange: (graph: WorkflowGraph) => void;
}): JSX.Element {
  const [libraryOpen, setLibraryOpen] = useState(false);

  function addFromLibrary(type: WorkflowNodeType): void {
    const position = toFlow(visibleCenter(container));
    onChange(graphWithNode(graph, type, position, agents[0] ?? "", human));
  }

  return (
    <>
      <CanvasTools
        libraryOpen={libraryOpen}
        onToggleLibrary={() => setLibraryOpen((open) => !open)}
      />
      {libraryOpen ? <NodeLibrary onPick={addFromLibrary} /> : null}
    </>
  );
}

function Canvas({
  graph,
  states,
  className,
  onChange,
  agents = [],
  human = "",
  humans = [],
  rooms = [],
}: CanvasProps): JSX.Element {
  const { t } = useTranslation("workflows");
  const editable = onChange !== undefined;
  const container = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, flowToScreenPosition } = useReactFlow();
  const { zoom } = useViewport();
  const [selectedId, setSelectedId] = useState<string>();
  const { flow, editing } = useCanvasEditing(graph, states, onChange);
  const closePopover = useCallback(() => setSelectedId(undefined), []);

  const labelledEdges = useMemo(
    () => flow.edges.map((edge) => translateEdge(edge, t)),
    [flow.edges, t],
  );

  const selectNode: NodeMouseHandler<FlowNode> = (_event, node) => {
    if (!editable || node.data.kind !== "step") return;
    setSelectedId(node.id);
  };

  return (
    <div
      ref={container}
      className={cn(
        "workflow-canvas",
        editable && "workflow-canvas-editing",
        className,
      )}
    >
      <CanvasFlow
        nodes={flow.nodes}
        edges={labelledEdges}
        editing={editing}
        drawings={graph.drawings}
        onNodeClick={selectNode}
      />
      {onChange === undefined ? null : (
        <>
          <SelectedNodePopover
            graph={graph}
            selectedId={selectedId}
            nodes={flow.nodes}
            zoom={zoom}
            toScreen={flowToScreenPosition}
            container={container.current}
            agents={agents}
            humans={humans}
            rooms={rooms}
            onChange={onChange}
            onClose={closePopover}
          />
          <EditingControls
            graph={graph}
            agents={agents}
            human={human}
            container={container.current}
            toFlow={screenToFlowPosition}
            onChange={onChange}
          />
        </>
      )}
    </div>
  );
}

export function WorkflowCanvas(props: CanvasProps): JSX.Element {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
