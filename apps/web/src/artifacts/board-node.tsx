import type { Node, NodeProps } from "@xyflow/react";
import type { MouseEvent } from "react";
import { cn } from "../lib/cn.ts";
import type { DesignComment } from "./design-queries.ts";

export type Tool = "select" | "hand" | "comment";
export type Pin = { board: string; x: number; y: number };

export type BoardData = {
  file: string;
  title: string;
  src: string;
  w: number;
  h: number;
  tool: Tool;
  comments: DesignComment[];
  onPin: (pin: Pin) => void;
  onFocus: (file: string) => void;
};
export type BoardNode = Node<BoardData, "board">;

/** Where a click fell, in the board's own pixels whatever the zoom. */
function pointOn(event: MouseEvent<HTMLElement>, data: BoardData): Pin {
  const box = event.currentTarget.getBoundingClientRect();
  const scale = box.width / data.w;
  return {
    board: data.file,
    x: Math.round((event.clientX - box.left) / scale),
    y: Math.round((event.clientY - box.top) / scale),
  };
}

/**
 * One board: its page drawn at its size, under a sheet that takes the
 * pointer, so the canvas pans and pins land where they are clicked.
 */
export function BoardView({ data, selected }: NodeProps<BoardNode>) {
  return (
    <div style={{ width: data.w }}>
      <small className="mb-1 block truncate text-xs text-muted">
        {data.title}
      </small>
      <div
        className={cn(
          "relative overflow-hidden border border-line bg-white",
          selected && "outline-2 outline-offset-2 outline-accent",
        )}
        style={{ width: data.w, height: data.h }}
      >
        <iframe
          src={data.src}
          title={data.title}
          sandbox="allow-scripts"
          tabIndex={-1}
          className="pointer-events-none h-full w-full border-0"
        />
        <button
          type="button"
          aria-label={data.title}
          onDoubleClick={() => data.onFocus(data.file)}
          onClick={(event) => {
            if (data.tool === "comment") data.onPin(pointOn(event, data));
          }}
          className={cn(
            "absolute inset-0 bg-transparent",
            data.tool === "comment" ? "cursor-crosshair nodrag" : "",
          )}
        />
        {data.comments.map((comment, index) => (
          <span
            key={comment.id}
            title={comment.text}
            className={cn(
              "absolute grid size-6 -translate-y-full place-items-center rounded-[50%_50%_50%_0] border-2 border-surface text-xs font-bold text-white",
              comment.settled ? "bg-muted" : "bg-human",
            )}
            style={{ left: comment.x, top: comment.y }}
          >
            {comment.settled ? "✓" : index + 1}
          </span>
        ))}
      </div>
    </div>
  );
}

export const boardTypes = { board: BoardView };
