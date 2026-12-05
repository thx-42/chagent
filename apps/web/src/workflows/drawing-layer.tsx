import type { WorkflowGraph } from "@chagent/shared";
import { useReactFlow } from "@xyflow/react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  useRef,
} from "react";
import { cn } from "../lib/cn.ts";

type Point = [number, number];

/** An SVG path through the points, in flow coordinates. */
export function drawingPath(points: readonly (readonly number[])[]): string {
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x ?? 0} ${y ?? 0}`)
    .join(" ");
}

/** The saved strokes, plus the one being drawn; selectable in selection mode. */
export function DrawingLayer({
  drawings,
  preview,
  selectedId,
  selectable,
  selectLabel,
  onSelect,
}: {
  drawings: WorkflowGraph["drawings"];
  preview: readonly Point[];
  selectedId: string | undefined;
  selectable: boolean;
  selectLabel: string;
  onSelect: (id: string) => void;
}) {
  return (
    <svg
      className={cn("workflow-ink", selectable && "workflow-ink-selectable")}
      aria-hidden={selectable ? undefined : true}
    >
      <title>{selectLabel}</title>
      {drawings.map((drawing) => (
        <path
          key={drawing.id}
          d={drawingPath(drawing.points)}
          className={cn(selectedId === drawing.id && "selected")}
          {...(selectable
            ? {
                role: "button",
                tabIndex: 0,
                "aria-label": selectLabel,
                onClick: (event: MouseEvent<SVGPathElement>) => {
                  event.stopPropagation();
                  onSelect(drawing.id);
                },
                onKeyDown: (event: KeyboardEvent<SVGPathElement>) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  onSelect(drawing.id);
                },
              }
            : {})}
        />
      ))}
      {preview.length < 2 ? null : (
        <path className="workflow-ink-preview" d={drawingPath(preview)} />
      )}
    </svg>
  );
}

function pointAt(
  event: ReactPointerEvent<SVGSVGElement>,
  toFlow: (point: { x: number; y: number }) => { x: number; y: number },
): Point {
  const position = toFlow({ x: event.clientX, y: event.clientY });
  return [Math.round(position.x), Math.round(position.y)];
}

/** A transparent layer that turns a drag on the pane into free-hand points. */
export function DrawingSurface({
  onPreview,
  onAdd,
}: {
  onPreview: (points: Point[]) => void;
  onAdd: (points: Point[]) => void;
}) {
  const { screenToFlowPosition } = useReactFlow();
  const points = useRef<Point[]>([]);
  const drawing = useRef(false);

  function start(event: ReactPointerEvent<SVGSVGElement>): void {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    points.current = [pointAt(event, screenToFlowPosition)];
    onPreview(points.current);
  }

  function move(event: ReactPointerEvent<SVGSVGElement>): void {
    if (!drawing.current) return;
    points.current = [...points.current, pointAt(event, screenToFlowPosition)];
    onPreview(points.current);
  }

  function end(event: ReactPointerEvent<SVGSVGElement>): void {
    if (!drawing.current) return;
    drawing.current = false;
    const done = points.current;
    points.current = [];
    onPreview([]);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (done.length >= 2) onAdd(done);
  }

  return (
    <svg
      className="flow-draw-surface"
      aria-hidden="true"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
