import "@xyflow/react/dist/style.css";
import type { WorkflowGraph, WorkflowNodeType } from "@chagent/shared";
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  type Node,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  ViewportPortal,
} from "@xyflow/react";
import type { TFunction } from "i18next";
import { type JSX, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { CanvasTools } from "./canvas-tools.tsx";
import type { FlowData, StepState } from "./flow-model.ts";
import { addNode } from "./graph-edit.ts";
import { freeNodeId, newNode } from "./node-defaults.ts";
import { NodeLibrary } from "./node-library.tsx";
import { type CanvasEditing, useCanvasEditing } from "./use-canvas-editing.ts";
import { nodeTypes } from "./workflow-node.tsx";
import "./workflow-canvas.css";

type FlowNode = Node<FlowData>;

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
}: {
  nodes: FlowNode[];
  edges: Edge[];
  editing: CanvasEditing;
  drawings: WorkflowGraph["drawings"];
}): JSX.Element {
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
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
};

function Canvas({
  graph,
  states,
  className,
  onChange,
  agents = [],
  human = "",
}: CanvasProps): JSX.Element {
  const { t } = useTranslation("workflows");
  const editable = onChange !== undefined;
  const container = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();
  const [libraryOpen, setLibraryOpen] = useState(false);
  const { flow, editing } = useCanvasEditing(graph, states, onChange);

  const labelledEdges = useMemo(
    () => flow.edges.map((edge) => translateEdge(edge, t)),
    [flow.edges, t],
  );

  function addFromLibrary(type: WorkflowNodeType): void {
    if (onChange === undefined) return;
    const position = screenToFlowPosition(visibleCenter(container.current));
    onChange(graphWithNode(graph, type, position, agents[0] ?? "", human));
  }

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
      />
      {editable ? (
        <>
          <CanvasTools
            libraryOpen={libraryOpen}
            onToggleLibrary={() => setLibraryOpen((open) => !open)}
          />
          {libraryOpen ? <NodeLibrary onPick={addFromLibrary} /> : null}
        </>
      ) : null}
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
