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
  ViewportPortal,
} from "@xyflow/react";
import { type JSX, type MouseEvent, useState } from "react";
import { cn } from "../lib/cn.ts";
import { AnnotationActionsProvider } from "./annotation-actions.tsx";
import { type CanvasTool, CanvasTools } from "./canvas-tools.tsx";
import { DrawingLayer, DrawingSurface } from "./drawing-layer.tsx";
import type { FlowData, StepState } from "./flow-model.ts";
import { addNode } from "./graph-edit.ts";
import { freeNodeId, newNode } from "./node-defaults.ts";
import type { RoomOption } from "./node-forms.tsx";
import { NodeLibrary } from "./node-library.tsx";
import { SelectedNodePopover } from "./node-popover.tsx";
import type { CanvasEditing } from "./use-canvas-editing.ts";
import { type CanvasView, useCanvasView } from "./use-canvas-view.ts";
import { nodeTypes } from "./workflow-node.tsx";
import "./workflow-canvas.css";

type FlowNode = Node<FlowData>;
type ToScreen = (point: { x: number; y: number }) => { x: number; y: number };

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
  preview,
  selectedDrawingId,
  selectableDrawings,
  selectLabel,
  onSelectDrawing,
  onNodeClick,
  onPaneClick,
}: {
  nodes: FlowNode[];
  edges: Edge[];
  editing: CanvasEditing;
  drawings: WorkflowGraph["drawings"];
  preview: readonly [number, number][];
  selectedDrawingId: string | undefined;
  selectableDrawings: boolean;
  selectLabel: string;
  onSelectDrawing: (id: string) => void;
  onNodeClick: NodeMouseHandler<FlowNode>;
  onPaneClick: (event: MouseEvent) => void;
}): JSX.Element {
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      onNodeClick={onNodeClick}
      onPaneClick={onPaneClick}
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
        <DrawingLayer
          drawings={drawings}
          preview={preview}
          selectedId={selectedDrawingId}
          selectable={selectableDrawings}
          selectLabel={selectLabel}
          onSelect={onSelectDrawing}
        />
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
  tool,
  onToolChange,
  selectedCount,
  onGroup,
}: {
  graph: WorkflowGraph;
  agents: readonly string[];
  human: string;
  container: HTMLDivElement | null;
  toFlow: ToScreen;
  onChange: (graph: WorkflowGraph) => void;
  tool: CanvasTool;
  onToolChange: (tool: CanvasTool) => void;
  selectedCount: number;
  onGroup: (label: string) => void;
}): JSX.Element {
  const [libraryOpen, setLibraryOpen] = useState(false);

  function addFromLibrary(type: WorkflowNodeType): void {
    const position = toFlow(visibleCenter(container));
    onChange(graphWithNode(graph, type, position, agents[0] ?? "", human));
  }

  return (
    <>
      <CanvasTools
        tool={tool}
        onToolChange={onToolChange}
        libraryOpen={libraryOpen}
        onToggleLibrary={() => setLibraryOpen((open) => !open)}
        groupDisabled={selectedCount === 0}
        onGroup={onGroup}
      />
      {libraryOpen ? <NodeLibrary onPick={addFromLibrary} /> : null}
    </>
  );
}

function CanvasStage({ view }: { view: CanvasView }): JSX.Element {
  const nodes =
    view.annotations.draftNode === undefined
      ? view.flow.nodes
      : [...view.flow.nodes, view.annotations.draftNode];
  const canvas = (
    <CanvasFlow
      nodes={nodes}
      edges={view.labelledEdges}
      editing={view.editing}
      drawings={view.graph.drawings}
      preview={view.annotations.drawingPreview}
      selectedDrawingId={view.annotations.selectedDrawingId}
      selectableDrawings={view.editable && view.annotations.tool === "select"}
      selectLabel={view.selectLabel}
      onSelectDrawing={view.annotations.selectDrawing}
      onNodeClick={view.selectNode}
      onPaneClick={view.clickPane}
    />
  );

  return (
    <>
      {view.editable ? (
        <AnnotationActionsProvider actions={view.annotations.actions}>
          {canvas}
        </AnnotationActionsProvider>
      ) : (
        canvas
      )}
      {view.editable && view.annotations.tool === "draw" ? (
        <DrawingSurface
          onPreview={view.annotations.previewDrawing}
          onAdd={view.annotations.addDrawing}
        />
      ) : null}
    </>
  );
}

function CanvasOverlays({
  view,
  onChange,
  agents,
  humans,
  rooms,
  human,
}: {
  view: CanvasView;
  onChange: (graph: WorkflowGraph) => void;
  agents: readonly string[];
  humans: readonly string[];
  rooms: readonly RoomOption[];
  human: string;
}): JSX.Element {
  return (
    <>
      <SelectedNodePopover
        graph={view.graph}
        selectedId={view.selectedId}
        nodes={view.flow.nodes}
        zoom={view.zoom}
        toScreen={view.flowToScreenPosition}
        container={view.container.current}
        agents={agents}
        humans={humans}
        rooms={rooms}
        onChange={onChange}
        onClose={view.closePopover}
      />
      <EditingControls
        graph={view.graph}
        agents={agents}
        human={human}
        container={view.container.current}
        toFlow={view.screenToFlowPosition}
        onChange={onChange}
        tool={view.annotations.tool}
        onToolChange={view.annotations.setTool}
        selectedCount={view.annotations.selectedCount}
        onGroup={view.annotations.groupSelection}
      />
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
  const view = useCanvasView({ graph, states, onChange });

  return (
    <div
      ref={view.container}
      className={cn(
        "workflow-canvas",
        view.editable && "workflow-canvas-editing",
        className,
      )}
    >
      <CanvasStage view={view} />
      {view.editable && onChange !== undefined ? (
        <CanvasOverlays
          view={view}
          onChange={onChange}
          agents={agents}
          humans={humans}
          rooms={rooms}
          human={human}
        />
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
