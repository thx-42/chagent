import {
  type DragEndEvent,
  type DragMoveEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useState } from "react";
import {
  type DropZone,
  dropZone,
  holdsLayers,
  type LayerDrop,
  layerDrop,
} from "./design-layers.ts";
import type { Layer } from "./design-queries.ts";

/** Where a dragged layer would land, shown on the row under the pointer. */
export type DropHint = {
  target: number;
  zone: DropZone;
  drop: LayerDrop;
};

function hintOf(
  layers: Layer[],
  event: DragMoveEvent | DragEndEvent,
): DropHint | undefined {
  const over = event.over;
  const start = event.activatorEvent;
  if (!over || !(start instanceof MouseEvent)) return undefined;
  const target = Number(over.id);
  const layer = layers.find((each) => each.id === target);
  if (!layer) return undefined;
  const zone = dropZone(
    start.clientY + event.delta.y,
    over.rect,
    holdsLayers(layers, layer),
  );
  return {
    target,
    zone,
    drop: layerDrop(layers, Number(event.active.id), target, zone),
  };
}

/**
 * A layer dragged over the others (D-135): above, below or into a frame,
 * moved by the server's `move`. Into itself or its own is refused.
 */
export function useLayerDrag(
  layers: Layer[],
  onMove: (id: number, parent: number, index: number) => void,
) {
  const sensors = useSensors(
    // A click on a row still picks it: a drag starts past a few pixels.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );
  const [hint, setHint] = useState<DropHint | undefined>(undefined);
  const [dragging, setDragging] = useState<number | undefined>(undefined);
  const done = () => {
    setHint(undefined);
    setDragging(undefined);
  };
  return {
    hint,
    dragging,
    context: {
      sensors,
      onDragStart: (event: { active: { id: string | number } }) =>
        setDragging(Number(event.active.id)),
      onDragMove: (event: DragMoveEvent) => setHint(hintOf(layers, event)),
      onDragEnd: (event: DragEndEvent) => {
        const last = hintOf(layers, event);
        done();
        if (last && typeof last.drop === "object") {
          onMove(Number(event.active.id), last.drop.parent, last.drop.index);
        }
      },
      onDragCancel: done,
    },
  };
}
