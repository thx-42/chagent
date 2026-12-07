import "@xyflow/react/dist/style.css";
import type { Canvas } from "@chagent/shared";
import {
  Background,
  BackgroundVariant,
  type NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type BoardNode,
  boardTypes,
  type Pin,
  type Tool,
} from "./board-node.tsx";
import { Controls } from "./canvas-controls.tsx";
import { boardNodes, type Point, useNotes } from "./canvas-nodes.ts";
import { CommentBubble } from "./comment-bubble.tsx";
import { DesignHeader } from "./design-header.tsx";
import { DesignPanel } from "./design-panel.tsx";
import { useCanvas, useComments } from "./design-queries.ts";
import { Focused } from "./focused-board.tsx";
import { type NoteNode, NoteView } from "./note-node.tsx";
import type { Previewable } from "./queries.ts";
import { useDesignEditor, useSaveDesign } from "./use-design-editor.ts";

const nodeTypes = { ...boardTypes, note: NoteView };

type Shown = BoardNode | NoteNode;

/**
 * The nodes are rebuilt on each change of the design; what the canvas
 * measured of them, and where a note is being dragged, carries over, or a
 * board would hide until measured again.
 */
function useKept(nodes: Shown[]) {
  const measured = useRef(new Map<string, Shown["measured"]>());
  const moved = useRef(new Map<string, Point>());
  const [, bump] = useState(0);
  const onChange = (changes: NodeChangeset<Shown>) => {
    for (const change of changes) {
      if (change.type === "dimensions" && change.dimensions) {
        measured.current.set(change.id, change.dimensions);
      } else if (change.type === "position" && change.position) {
        moved.current.set(change.id, change.position);
      }
    }
    bump((n) => n + 1);
  };
  const shown = nodes.map((node) => ({
    ...node,
    measured: measured.current.get(node.id),
    position: moved.current.get(node.id) ?? node.position,
  })) as Shown[];
  return { nodes: shown, onChange };
}

/** The canvas itself: a click on its background drops a note there. */
function Flow({
  nodes,
  tool,
  onNote,
  onNoteMoved,
}: {
  nodes: Shown[];
  tool: Tool;
  onNote: (at: Point) => void;
  onNoteMoved: (id: string, at: Point) => void;
}) {
  const flow = useReactFlow();
  const kept = useKept(nodes);
  return (
    <ReactFlow
      nodes={kept.nodes}
      onNodesChange={kept.onChange}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.1 }}
      minZoom={0.05}
      maxZoom={2}
      panOnDrag={tool === "select" || tool === "hand"}
      // A double click rewrites a text on a board (D-126).
      zoomOnDoubleClick={false}
      nodesConnectable={false}
      proOptions={{ hideAttribution: true }}
      onPaneClick={(event) =>
        onNote(
          flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
        )
      }
      onNodeDragStop={(_event, node) => {
        if (node.type === "note") onNoteMoved(node.id, node.position);
      }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={16}
        size={1}
        color="var(--line)"
      />
    </ReactFlow>
  );
}

/** What opens over the canvas: a comment being written, a board alone. */
function Overlays({
  view,
  signedIn,
  pin,
  focused,
  titleOf,
  onPin,
  onFocus,
}: {
  view: Previewable;
  signedIn: boolean;
  pin: Pin | undefined;
  focused: string | undefined;
  titleOf: (file: string) => string;
  onPin: (pin: Pin | undefined) => void;
  onFocus: (file: string | undefined) => void;
}) {
  return (
    <>
      {pin ? (
        <CommentBubble
          artifactId={view.artifact.id}
          pin={pin}
          boardTitle={titleOf(pin.board)}
          onDone={() => onPin(undefined)}
        />
      ) : null}
      {focused ? (
        <Focused
          view={view}
          file={focused}
          title={titleOf(focused)}
          signedIn={signedIn}
          onBack={() => onFocus(undefined)}
        />
      ) : null}
    </>
  );
}

function CanvasBody({
  view,
  canvas,
  signedIn,
  member,
  editVersion,
}: {
  view: Previewable;
  canvas: Canvas;
  signedIn: boolean;
  member: boolean;
  editVersion: number | undefined;
}) {
  const editable = member && editVersion !== undefined;
  const [tool, setTool] = useState<Tool>("select");
  const [pin, setPin] = useState<Pin | undefined>(undefined);
  const [focused, setFocused] = useState<string | undefined>(undefined);
  const comments = useComments(view.artifact.id, member).data?.comments ?? [];
  const saving = useSaveDesign(view.artifact.id, editVersion);
  const save = saving.mutate;
  const editor = useDesignEditor(save);
  const notes = useNotes(canvas.notes ?? [], editable, save);
  const nodes = [
    ...boardNodes(canvas, view.contentUrl, comments, {
      tool,
      editable,
      onPin: setPin,
      onFrame: editor.onFrame,
      frameOf: editor.frameOf,
      onWrite: editor.setWriting,
      writing: editor.writing,
    }),
    ...notes.nodes,
  ];
  const titleOf = (file: string) =>
    canvas.boards.find((board) => board.file === file)?.title ?? file;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DesignHeader
        title={view.artifact.title}
        canvas={canvas}
        focused={focused !== undefined}
        tool={tool}
        editable={editable}
        onFocus={setFocused}
        onTool={setTool}
      />
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 bg-bg">
          <Flow
            nodes={nodes}
            tool={tool}
            onNote={(at) => {
              if (tool !== "note") return;
              notes.add(at);
              setTool("select");
            }}
            onNoteMoved={notes.move}
          />
          <Controls
            tool={editable ? tool : undefined}
            onTool={setTool}
            saving={saving}
          />
          <Overlays
            view={view}
            signedIn={signedIn}
            pin={pin}
            focused={focused}
            titleOf={titleOf}
            onPin={setPin}
            onFocus={setFocused}
          />
        </div>
        <DesignPanel
          view={view}
          canvas={canvas}
          comments={comments}
          editor={editor}
          titleOf={titleOf}
          save={save}
        />
      </div>
    </div>
  );
}

/**
 * A design: its boards on a canvas that pans and zooms (D-123), changed by
 * hand at its latest version (D-126).
 */
export function DesignCanvas({
  view,
  signedIn,
  member,
  editVersion,
}: {
  view: Previewable;
  signedIn: boolean;
  member: boolean;
  /** The latest version, when it is the one shown and may be changed. */
  editVersion?: number | undefined;
}) {
  const { t } = useTranslation("artifacts");
  const canvas = useCanvas(view.contentUrl);
  if (!canvas.data) {
    return (
      <p className="t3 p-4 text-sm">
        {canvas.error ? t("design.broken") : t("panel.loading")}
      </p>
    );
  }
  return (
    <ReactFlowProvider>
      <CanvasBody
        view={view}
        canvas={canvas.data}
        signedIn={signedIn}
        member={member}
        editVersion={editVersion}
      />
    </ReactFlowProvider>
  );
}
