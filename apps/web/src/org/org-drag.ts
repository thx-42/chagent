import { type DragEvent, useState } from "react";

/** Types of their own, so a dragged file or text never lands in the chart. */
const types = {
  agent: "application/x-chagent-agent",
  group: "application/x-chagent-group",
} as const;

export type Dragged = { kind: keyof typeof types; id: string };

export const dragProps = (dragged: Dragged) => ({
  draggable: true,
  onDragStart: (event: DragEvent) => {
    event.stopPropagation();
    event.dataTransfer.setData(types[dragged.kind], dragged.id);
    event.dataTransfer.effectAllowed = "move";
  },
});

function draggedOf(event: DragEvent): Dragged | undefined {
  for (const kind of ["agent", "group"] as const) {
    const id = event.dataTransfer.getData(types[kind]);
    if (id) return { kind, id };
  }
  return undefined;
}

/**
 * A place something may be dropped on; lights up while it is over it. Only
 * the kinds it accepts stop there: the others go on to what is around it.
 */
export function useDropTarget(
  accepts: readonly Dragged["kind"][],
  onDrop: (dragged: Dragged) => void,
) {
  const [over, setOver] = useState(false);
  const wanted = (event: DragEvent) =>
    accepts.some((kind) => event.dataTransfer.types.includes(types[kind]));
  return {
    over,
    targetProps: {
      onDragOver: (event: DragEvent) => {
        if (!wanted(event)) return;
        event.preventDefault();
        event.stopPropagation();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (event: DragEvent) => {
        if (!wanted(event)) return;
        event.preventDefault();
        event.stopPropagation();
        setOver(false);
        const dragged = draggedOf(event);
        if (dragged && accepts.includes(dragged.kind)) onDrop(dragged);
      },
    },
  };
}
