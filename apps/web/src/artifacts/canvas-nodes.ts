import type { Canvas, CanvasNote } from "@chagent/shared";
import type { BoardData, BoardNode } from "./board-node.tsx";
import type { DesignComment } from "./design-queries.ts";
import type { NoteNode } from "./note-node.tsx";
import type { DesignChange, DesignEditor } from "./use-design-editor.ts";

export type Point = { x: number; y: number };

export type Handlers = Pick<
  BoardData,
  | "tool"
  | "editable"
  | "onPin"
  | "onFrame"
  | "frameOf"
  | "onWrite"
  | "onInsert"
  | "onDraw"
> & { writing: string | undefined };

/** What the boards need of the editor: their frames and the text being written. */
export function editorHandlers(editor: DesignEditor) {
  return {
    onFrame: editor.onFrame,
    frameOf: editor.frameOf,
    onWrite: editor.setWriting,
    writing: editor.writing,
  };
}

/** A board's title by its file. */
export const titleOfBoard = (canvas: Canvas) => (file: string) =>
  canvas.boards.find((board) => board.file === file)?.title ?? file;

export function boardNodes(
  canvas: Canvas,
  contentUrl: string,
  comments: DesignComment[],
  { writing, ...handlers }: Handlers,
): BoardNode[] {
  return canvas.boards.map((board) => ({
    id: board.file,
    type: "board",
    position: { x: board.x, y: board.y },
    draggable: false,
    data: {
      ...board,
      ...handlers,
      writing: writing === board.file,
      src: `${contentUrl}${board.file}`,
      comments: comments.filter((comment) => comment.board === board.file),
    },
  }));
}

/** The notes on the canvas, each change saved as a version. */
export function useNotes(
  notes: CanvasNote[],
  editable: boolean,
  save: (change: DesignChange) => void,
) {
  const change = (next: CanvasNote[]) => save({ notes: next });
  const add = (at: Point) => {
    if (!editable) return;
    const id = crypto.randomUUID().slice(0, 12);
    change([...notes, { id, ...at, text: "" }]);
  };
  const move = (id: string, at: Point) =>
    change(notes.map((note) => (note.id === id ? { ...note, ...at } : note)));
  return { nodes: noteNodes(notes, editable, change), add, move };
}

function noteNodes(
  notes: CanvasNote[],
  editable: boolean,
  change: (notes: CanvasNote[]) => void,
): NoteNode[] {
  return notes.map((note) => ({
    id: note.id,
    type: "note",
    position: { x: note.x, y: note.y },
    draggable: editable,
    data: {
      text: note.text,
      editable,
      onText: (id, text) =>
        change(
          notes.map((each) => (each.id === id ? { ...each, text } : each)),
        ),
      onRemove: (id) => change(notes.filter((each) => each.id !== id)),
    },
  }));
}
