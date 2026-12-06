import type { WorkflowGraph, WorkflowNodeType } from "@chagent/shared";
import { type DragEvent, type JSX, useEffect, useRef, useState } from "react";
import { type CanvasTool, CanvasTools } from "./canvas-tools.tsx";
import { addNode } from "./graph-edit.ts";
import { freeNodeId, newNode } from "./node-defaults.ts";
import { libraryType, NODE_DRAG_TYPE, NodeLibrary } from "./node-library.tsx";

type Point = { x: number; y: number };

/** Where a right click asked for a block: on screen, and on the canvas. */
export type AddMenu = { screen: Point; flow: Point };

/** Adds a fresh node of `type` at a point of the canvas. */
export type AddAt = (type: WorkflowNodeType, position: Point) => void;

const MENU_WIDTH = 300;
const MENU_HEIGHT = 420;

export function useAddAt({
  graph,
  agents,
  human,
  onChange,
}: {
  graph: WorkflowGraph;
  agents: readonly string[];
  human: string;
  onChange: (graph: WorkflowGraph) => void;
}): AddAt {
  return (type, position) =>
    onChange(
      addNode(
        graph,
        newNode(type, {
          id: freeNodeId(graph, type),
          position,
          agent: agents[0] ?? "",
          human,
        }),
      ),
    );
}

/** A library entry dropped on the canvas becomes a node where it lands. */
export function dropHandlers(
  addAt: AddAt,
  toFlow: (point: Point) => Point,
): {
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
} {
  return {
    onDragOver: (event) => {
      if (!event.dataTransfer.types.includes(NODE_DRAG_TYPE)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    onDrop: (event) => {
      const type = libraryType(event.dataTransfer.getData(NODE_DRAG_TYPE));
      if (type === undefined) return;
      event.preventDefault();
      addAt(type, toFlow({ x: event.clientX, y: event.clientY }));
    },
  };
}

/** The library at the cursor, after a right click on the empty canvas. */
export function AddMenuPopover({
  menu,
  container,
  addAt,
  onClose,
}: {
  menu: AddMenu;
  container: HTMLDivElement | null;
  addAt: AddAt;
  onClose: () => void;
}): JSX.Element {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function outside(event: PointerEvent): void {
      if (!box.current?.contains(event.target as Node)) onClose();
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onClose]);

  const bounds = container?.getBoundingClientRect();
  const left = Math.max(
    8,
    Math.min(
      menu.screen.x - (bounds?.left ?? 0),
      (bounds?.width ?? MENU_WIDTH) - MENU_WIDTH - 8,
    ),
  );
  const top = Math.max(
    8,
    Math.min(
      menu.screen.y - (bounds?.top ?? 0),
      (bounds?.height ?? MENU_HEIGHT) - MENU_HEIGHT - 8,
    ),
  );

  return (
    <div ref={box}>
      <NodeLibrary
        floating
        style={{ left, top }}
        onClose={onClose}
        onPick={(type) => {
          addAt(type, menu.flow);
          onClose();
        }}
      />
    </div>
  );
}

function visibleCenter(element: HTMLElement | null): Point {
  if (element === null) return { x: 0, y: 0 };
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** The tool column and the library panel it opens. */
export function EditingControls({
  container,
  toFlow,
  addAt,
  tool,
  onToolChange,
  selectedCount,
  onGroup,
}: {
  container: HTMLDivElement | null;
  toFlow: (point: Point) => Point;
  addAt: AddAt;
  tool: CanvasTool;
  onToolChange: (tool: CanvasTool) => void;
  selectedCount: number;
  onGroup: (label: string) => void;
}): JSX.Element {
  const [libraryOpen, setLibraryOpen] = useState(false);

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
      {libraryOpen ? (
        <NodeLibrary
          onClose={() => setLibraryOpen(false)}
          onPick={(type) => addAt(type, toFlow(visibleCenter(container)))}
        />
      ) : null}
    </>
  );
}
