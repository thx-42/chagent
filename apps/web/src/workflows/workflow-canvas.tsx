import "@xyflow/react/dist/style.css";
import type { WorkflowGraph } from "@chagent/shared";
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  type ReactFlowProps,
  ReactFlowProvider,
  ViewportPortal,
} from "@xyflow/react";
import { type JSX, type MouseEvent, useState } from "react";
import { cn } from "../lib/cn.ts";
import { AnnotationActionsProvider } from "./annotation-actions.tsx";
import {
  type AddAt,
  type AddMenu,
  AddMenuPopover,
  dropHandlers,
  EditingControls,
  useAddAt,
} from "./canvas-add.tsx";
import { DrawingLayer, DrawingSurface } from "./drawing-layer.tsx";
import type { FlowData, StepState } from "./flow-model.ts";
import type { RoomOption } from "./node-forms.tsx";
import { SelectedNodePopover } from "./node-popover.tsx";
import type { CanvasEditing } from "./use-canvas-editing.ts";
import { type CanvasView, useCanvasView } from "./use-canvas-view.ts";
import { nodeTypes } from "./workflow-node.tsx";
import "./workflow-canvas.css";

type FlowNode = Node<FlowData>;
type AddingHandlers = Partial<
  Pick<ReactFlowProps<FlowNode>, "onPaneContextMenu" | "onDragOver" | "onDrop">
>;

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
  onNodeContextMenu,
  onPaneClick,
  adding,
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
  onNodeContextMenu: NodeMouseHandler<FlowNode>;
  onPaneClick: (event: MouseEvent) => void;
  adding: AddingHandlers;
}): JSX.Element {
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      onNodeClick={onNodeClick}
      onNodeContextMenu={onNodeContextMenu}
      onPaneClick={onPaneClick}
      {...adding}
      {...editing}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={22}
        size={1}
        color="var(--line-2)"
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

type Adding = {
  addAt: AddAt;
  openMenu: (menu: AddMenu) => void;
};

function CanvasStage({
  view,
  adding,
}: {
  view: CanvasView;
  adding: Adding | undefined;
}): JSX.Element {
  const nodes =
    view.annotations.draftNode === undefined
      ? view.flow.nodes
      : [...view.flow.nodes, view.annotations.draftNode];
  const toFlow = view.screenToFlowPosition;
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
      onNodeContextMenu={view.contextNode}
      onPaneClick={view.clickPane}
      adding={
        adding
          ? {
              ...dropHandlers(adding.addAt, toFlow),
              onPaneContextMenu: (
                event: MouseEvent | globalThis.MouseEvent,
              ) => {
                event.preventDefault();
                const screen = { x: event.clientX, y: event.clientY };
                adding.openMenu({ screen, flow: toFlow(screen) });
              },
            }
          : {}
      }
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
  addAt,
  agents,
  humans,
  rooms,
}: {
  view: CanvasView;
  onChange: (graph: WorkflowGraph) => void;
  addAt: AddAt;
  agents: readonly string[];
  humans: readonly string[];
  rooms: readonly RoomOption[];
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
        container={view.container.current}
        toFlow={view.screenToFlowPosition}
        addAt={addAt}
        tool={view.annotations.tool}
        onToolChange={view.annotations.setTool}
        selectedCount={view.annotations.selectedCount}
        onGroup={view.annotations.groupSelection}
      />
    </>
  );
}

const ignore = (): void => undefined;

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
  const [menu, setMenu] = useState<AddMenu>();
  const addAt = useAddAt({
    graph,
    agents,
    human,
    onChange: onChange ?? ignore,
  });
  const adding =
    view.editable && onChange !== undefined
      ? { addAt, openMenu: setMenu }
      : undefined;

  return (
    <div
      ref={view.container}
      className={cn(
        "workflow-canvas",
        view.editable && "workflow-canvas-editing",
        className,
      )}
    >
      <CanvasStage view={view} adding={adding} />
      {adding && onChange !== undefined ? (
        <CanvasOverlays
          view={view}
          onChange={onChange}
          addAt={addAt}
          agents={agents}
          humans={humans}
          rooms={rooms}
        />
      ) : null}
      {adding && menu ? (
        <AddMenuPopover
          menu={menu}
          container={view.container.current}
          addAt={addAt}
          onClose={() => setMenu(undefined)}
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
