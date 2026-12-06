import "@xyflow/react/dist/style.css";
import type { Canvas } from "@chagent/shared";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { ArtifactFrame } from "./artifact-frame.tsx";
import {
  type BoardNode,
  boardTypes,
  type Pin,
  type Tool,
} from "./board-node.tsx";
import { CommentBubble } from "./comment-bubble.tsx";
import {
  type DesignComment,
  useCanvas,
  useComments,
} from "./design-queries.ts";
import { DesignSide } from "./design-side.tsx";
import type { Previewable } from "./queries.ts";

const tools: Tool[] = ["select", "hand", "comment"];

function Toolbar({
  tool,
  onTool,
}: {
  tool: Tool;
  onTool: (tool: Tool) => void;
}) {
  const { t } = useTranslation("artifacts");
  return (
    <div className="pointer-events-auto flex gap-0.5 rounded-sm border border-ink bg-surface p-0.5">
      {tools.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={tool === name}
          onClick={() => onTool(name)}
          className={cn(
            "min-h-8 rounded-sm px-3 text-sm font-semibold",
            tool === name ? "bg-ink text-bg" : "",
          )}
        >
          {t(`design.${name}`)}
        </button>
      ))}
    </div>
  );
}

function Zoom() {
  const { t } = useTranslation("artifacts");
  const flow = useReactFlow();
  const { zoom } = useViewport();
  const button = "min-h-7 px-2 text-sm";
  return (
    <div className="pointer-events-auto ml-auto flex items-center gap-0.5 rounded-sm border border-line bg-surface p-0.5 font-mono text-xs">
      <button
        type="button"
        className={button}
        aria-label={t("design.zoomOut")}
        onClick={() => void flow.zoomOut()}
      >
        −
      </button>
      <span className="min-w-12 text-center">{Math.round(zoom * 100)} %</span>
      <button
        type="button"
        className={button}
        aria-label={t("design.zoomIn")}
        onClick={() => void flow.zoomIn()}
      >
        +
      </button>
      <button
        type="button"
        className={button}
        onClick={() => void flow.fitView({ padding: 0.1 })}
      >
        {t("design.fit")}
      </button>
    </div>
  );
}

function boardNodes(
  canvas: Canvas,
  contentUrl: string,
  comments: DesignComment[],
  handlers: {
    tool: Tool;
    onPin: (pin: Pin) => void;
    onFocus: (file: string) => void;
  },
): BoardNode[] {
  return canvas.boards.map((board) => ({
    id: board.file,
    type: "board",
    position: { x: board.x, y: board.y },
    draggable: false,
    data: {
      ...board,
      ...handlers,
      src: `${contentUrl}${board.file}`,
      comments: comments.filter((comment) => comment.board === board.file),
    },
  }));
}

/** One board alone, at full size and working: links lead to the others. */
function Focused({
  view,
  file,
  title,
  signedIn,
  onBack,
}: {
  view: Previewable;
  file: string;
  title: string;
  signedIn: boolean;
  onBack: () => void;
}) {
  const { t } = useTranslation("artifacts");
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-sunken">
      <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <Button variant="secondary" onClick={onBack}>
          {t("design.back")}
        </Button>
        <span className="truncate text-sm font-semibold">{title}</span>
      </div>
      <ArtifactFrame
        src={`${view.contentUrl}${file}`}
        slug={view.artifact.slug}
        title={title}
        signedIn={signedIn}
        className="flex-1"
      />
    </div>
  );
}

function CanvasBody({
  view,
  canvas,
  signedIn,
  member,
}: {
  view: Previewable;
  canvas: Canvas;
  signedIn: boolean;
  member: boolean;
}) {
  const [tool, setTool] = useState<Tool>("select");
  const [pin, setPin] = useState<Pin | undefined>(undefined);
  const [focused, setFocused] = useState<string | undefined>(undefined);
  const comments = useComments(view.artifact.id, member).data?.comments ?? [];
  const nodes = useMemo(
    () =>
      boardNodes(canvas, view.contentUrl, comments, {
        tool,
        onPin: setPin,
        onFocus: setFocused,
      }),
    [canvas, view.contentUrl, comments, tool],
  );
  const titleOf = (file: string) =>
    canvas.boards.find((board) => board.file === file)?.title ?? file;
  return (
    <div className="flex min-h-0 flex-1">
      <div className="relative min-w-0 flex-1 bg-sunken">
        <ReactFlow
          nodes={nodes}
          nodeTypes={boardTypes}
          fitView
          fitViewOptions={{ padding: 0.1 }}
          minZoom={0.05}
          maxZoom={2}
          panOnDrag={tool !== "comment"}
          nodesConnectable={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={1}
            color="var(--line)"
          />
        </ReactFlow>
        {/* One bar: the tools and the zoom never cover each other. */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-end gap-2">
          {member ? <Toolbar tool={tool} onTool={setTool} /> : null}
          <Zoom />
        </div>
        {pin ? (
          <CommentBubble
            artifactId={view.artifact.id}
            pin={pin}
            boardTitle={titleOf(pin.board)}
            onDone={() => setPin(undefined)}
          />
        ) : null}
        {focused ? (
          <Focused
            view={view}
            file={focused}
            title={titleOf(focused)}
            signedIn={signedIn}
            onBack={() => setFocused(undefined)}
          />
        ) : null}
      </div>
      <DesignSide
        canvas={canvas}
        comments={comments}
        titleOf={titleOf}
        onPlay={setFocused}
      />
    </div>
  );
}

/** A design: its boards on a canvas that pans and zooms (D-120). */
export function DesignCanvas({
  view,
  signedIn,
  member,
}: {
  view: Previewable;
  signedIn: boolean;
  member: boolean;
}) {
  const { t } = useTranslation("artifacts");
  const canvas = useCanvas(view.contentUrl);
  if (!canvas.data) {
    return (
      <p className="p-4 text-sm text-muted">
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
      />
    </ReactFlowProvider>
  );
}
