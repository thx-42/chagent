import { useReactFlow, useViewport } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import type { Tool } from "./board-node.tsx";

const tools: Tool[] = ["select", "comment", "note"];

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

/**
 * One bar under the canvas: the tools (for who may change the design), how
 * a save is going, and the zoom; none ever covers another.
 */
export function Controls({
  tool,
  onTool,
  saving,
}: {
  tool: Tool | undefined;
  onTool: (tool: Tool) => void;
  saving: { isPending: boolean; error: Error | null };
}) {
  const { t } = useTranslation("artifacts");
  return (
    <>
      {saving.error ? (
        <p
          role="alert"
          className="absolute top-3 left-3 z-10 rounded-sm bg-surface px-2 py-1 text-xs text-danger"
        >
          {saving.error.message}
        </p>
      ) : null}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-end gap-2">
        {tool ? <Toolbar tool={tool} onTool={onTool} /> : null}
        {saving.isPending ? (
          <small className="text-xs text-muted">{t("editor.saving")}</small>
        ) : null}
        <Zoom />
      </div>
    </>
  );
}
