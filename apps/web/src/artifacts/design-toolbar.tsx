import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import type { Tool } from "./board-node.tsx";
import { Icon, type iconPaths } from "./design-icons.tsx";

type Entry = {
  icon: keyof typeof iconPaths;
  key: "select" | "hand" | "text" | "rectangle" | "frame" | "note" | "pencil";
  tool?: Tool;
};

const entries: Entry[] = [
  { icon: "select", key: "select", tool: "select" },
  { icon: "hand", key: "hand", tool: "hand" },
  { icon: "text", key: "text", tool: "text" },
  { icon: "rectangle", key: "rectangle", tool: "rect" },
  { icon: "frame", key: "frame", tool: "frame" },
  { icon: "note", key: "note", tool: "note" },
  { icon: "pencil", key: "pencil" },
];

/**
 * The floating tools: selection, hand, note, text, rectangle and frame act;
 * the pencil and the agent wait for the tasks that come later.
 */
export function DesignToolbar({
  tool,
  onTool,
}: {
  tool: Tool;
  onTool: (tool: Tool) => void;
}) {
  const { t } = useTranslation("artifacts");
  const soon = t("design.soon");
  return (
    <div className="pop pointer-events-auto absolute bottom-6 left-1/2 z-10 flex h-12 -translate-x-1/2 items-center gap-0.5 rounded-xl bg-raised p-1.5">
      {entries.map(({ icon, key, tool: own }) => (
        <button
          key={key}
          type="button"
          className={cn("icon-btn size-9", own === tool && "on")}
          aria-label={t(`design.${key}`)}
          aria-pressed={own === undefined ? undefined : own === tool}
          title={own === undefined ? soon : t(`design.${key}`)}
          disabled={own === undefined}
          onClick={() => {
            if (own !== undefined) onTool(own);
          }}
        >
          <Icon name={icon} />
        </button>
      ))}
      <span className="mx-1.5 h-6 w-px bg-line-2" aria-hidden="true" />
      <button type="button" className="btn btn-ghost h-9" disabled title={soon}>
        <Icon name="ask" />
        {t("design.ask")}
      </button>
    </div>
  );
}
