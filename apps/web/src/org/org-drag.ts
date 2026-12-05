import { type DragEvent, useState } from "react";

/** A type of its own, so a dragged file or text never lands in the chart. */
const dragType = "application/x-chagent-agent";

export const dragProps = (memberId: string) => ({
  draggable: true,
  onDragStart: (event: DragEvent) => {
    event.dataTransfer.setData(dragType, memberId);
    event.dataTransfer.effectAllowed = "move";
  },
});

/** A place an agent may be dropped on; lights up while one is over it. */
export function useDropTarget(
  self: string | null,
  onDrop: (draggedId: string) => void,
) {
  const [over, setOver] = useState(false);
  return {
    over,
    targetProps: {
      onDragOver: (event: DragEvent) => {
        if (!event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault();
        event.stopPropagation();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        setOver(false);
        const dragged = event.dataTransfer.getData(dragType);
        if (dragged && dragged !== self) onDrop(dragged);
      },
    },
  };
}
