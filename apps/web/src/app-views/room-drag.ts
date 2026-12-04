import type { DragEvent } from "react";

const types = {
  room: "application/x-chagent-room",
  category: "application/x-chagent-category",
} as const;

type Kind = keyof typeof types;

/** Makes an element draggable as a room or a category. */
export function draggableAs(kind: Kind, id: string) {
  return {
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.setData(types[kind], id);
      event.dataTransfer.effectAllowed = "move";
    },
  };
}

/** Accepts the dragged things the handlers name. */
export function dropTarget(
  handlers: Partial<Record<Kind, (id: string) => void>>,
) {
  const accepted = (event: DragEvent) =>
    (Object.keys(handlers) as Kind[]).find((kind) =>
      event.dataTransfer.types.includes(types[kind]),
    );
  return {
    onDragOver: (event: DragEvent) => {
      if (accepted(event) !== undefined) event.preventDefault();
    },
    onDrop: (event: DragEvent) => {
      const kind = accepted(event);
      if (kind === undefined) return;
      event.preventDefault();
      handlers[kind]?.(event.dataTransfer.getData(types[kind]));
    },
  };
}
