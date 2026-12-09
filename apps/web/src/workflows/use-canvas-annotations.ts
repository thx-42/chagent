import type { WorkflowGraph } from "@chagent/shared";
import type { Node } from "@xyflow/react";
import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import type { AnnotationActions } from "./annotation-actions.tsx";
import type { CanvasTool } from "./canvas-tools.tsx";
import type { FlowData } from "./flow-model.ts";
import {
  addComment,
  addDrawing,
  editComment,
  groupNodes,
  removeItems,
  renameGroup,
} from "./graph-edit.ts";

type Point = { x: number; y: number };
type ClickEvent = { clientX: number; clientY: number };
type InkPoint = [number, number];
type FlowNode = Node<FlowData>;
type DraftComment = { id: string; position: Point };

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA"
  );
}

function draftFlowNode(draft: DraftComment | undefined): FlowNode | undefined {
  if (draft === undefined) return undefined;
  return {
    id: `comment:${draft.id}`,
    type: "comment",
    position: draft.position,
    data: { kind: "comment", text: "" },
    style: { width: 176 },
    zIndex: 1,
  };
}

function useCommentEditing({
  graph,
  onChange,
  toFlow,
  onPlace,
}: {
  graph: WorkflowGraph;
  onChange: ((graph: WorkflowGraph) => void) | undefined;
  toFlow: (point: Point) => Point;
  onPlace: () => void;
}) {
  const [draft, setDraft] = useState<DraftComment>();
  const [editingCommentId, setEditingCommentId] = useState<string>();
  const sequence = useRef(0);

  function placeComment(event: ClickEvent): void {
    const position = toFlow({ x: event.clientX, y: event.clientY });
    sequence.current += 1;
    const id = `draft_${sequence.current}`;
    onPlace();
    setDraft({ id, position });
    setEditingCommentId(id);
  }

  function startCommentEdit(id: string): void {
    setEditingCommentId(id);
  }

  function commitComment(id: string, text: string): void {
    if (onChange === undefined) return;
    const current = draft?.id === id ? draft : undefined;
    if (current === undefined) {
      onChange(editComment(graph, id, text));
    } else {
      if (text.trim() !== "") {
        onChange(addComment(graph, { text, position: current.position }));
      }
      setDraft(undefined);
    }
    setEditingCommentId(undefined);
  }

  return {
    draft,
    editingCommentId,
    placeComment,
    startCommentEdit,
    commitComment,
  };
}

function useAnnotationKeys({
  enabled,
  graph,
  selectedDrawingId,
  onChange,
  setTool,
  setSelectedDrawingId,
}: {
  enabled: boolean;
  graph: WorkflowGraph;
  selectedDrawingId: string | undefined;
  onChange: ((graph: WorkflowGraph) => void) | undefined;
  setTool: (tool: CanvasTool) => void;
  setSelectedDrawingId: Dispatch<SetStateAction<string | undefined>>;
}): void {
  useEffect(() => {
    if (!enabled) return;
    function returnToSelect(event: KeyboardEvent): void {
      if (event.key === "Escape") setTool("select");
    }
    window.addEventListener("keydown", returnToSelect);
    return () => window.removeEventListener("keydown", returnToSelect);
  }, [enabled, setTool]);

  useEffect(() => {
    if (!enabled || onChange === undefined || selectedDrawingId === undefined) {
      return;
    }
    const change = onChange;
    const id = selectedDrawingId;
    function remove(event: KeyboardEvent): void {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (isTextField(event.target)) return;
      event.preventDefault();
      change(removeItems(graph, [id]));
      setSelectedDrawingId(undefined);
    }
    window.addEventListener("keydown", remove);
    return () => window.removeEventListener("keydown", remove);
  }, [enabled, graph, onChange, selectedDrawingId, setSelectedDrawingId]);
}

/** Comment, drawing and grouping state for an editable canvas. */
export function useCanvasAnnotations({
  graph,
  nodes,
  onChange,
  toFlow,
  clearSelection,
}: {
  graph: WorkflowGraph;
  nodes: readonly FlowNode[];
  onChange: ((graph: WorkflowGraph) => void) | undefined;
  toFlow: (point: Point) => Point;
  clearSelection: () => void;
}) {
  const [tool, setTool] = useState<CanvasTool>("select");
  const [selectedDrawingId, setSelectedDrawingId] = useState<string>();
  const [preview, setPreview] = useState<InkPoint[]>([]);
  const comments = useCommentEditing({
    graph,
    onChange,
    toFlow,
    onPlace: () => setSelectedDrawingId(undefined),
  });

  const selected = nodes
    .filter((node) => node.selected && node.data.kind === "step")
    .map((node) => node.id);

  function renameGroupLabel(id: string, label: string): void {
    onChange?.(renameGroup(graph, id, label));
  }

  function groupSelection(label: string): void {
    if (onChange === undefined || selected.length === 0) return;
    onChange(groupNodes(graph, selected, label));
  }

  function selectDrawing(id: string): void {
    clearSelection();
    setSelectedDrawingId(id);
  }

  useAnnotationKeys({
    enabled: onChange !== undefined,
    graph,
    selectedDrawingId,
    onChange,
    setTool,
    setSelectedDrawingId,
  });

  const actions: AnnotationActions = {
    editingCommentId: comments.editingCommentId,
    startCommentEdit: comments.startCommentEdit,
    commitComment: comments.commitComment,
    renameGroup: renameGroupLabel,
  };

  return {
    tool,
    setTool,
    draftNode: draftFlowNode(comments.draft),
    actions,
    placeComment: comments.placeComment,
    selectedCount: selected.length,
    groupSelection,
    selectedDrawingId,
    selectDrawing,
    clearDrawing: () => setSelectedDrawingId(undefined),
    drawingPreview: preview,
    previewDrawing: setPreview,
    addDrawing: (points: InkPoint[]) => {
      if (onChange !== undefined) onChange(addDrawing(graph, points));
    },
  };
}
