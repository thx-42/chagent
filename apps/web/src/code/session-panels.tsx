import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { BrowserView } from "../projects/ide/browser-panel.tsx";
import { TerminalView } from "../projects/ide/terminal-view.tsx";

type Panel = "preview" | "terminal";
const panels: readonly Panel[] = ["preview", "terminal"];

/**
 * What sits beside a session: the project's page (pointable) and its
 * terminal. Each mounts on its first showing and then stays, so the page
 * and the shell keep their state while the other is shown.
 */
export function SessionPanels({
  workspaceId,
  projectId,
  running,
  onElement,
}: {
  workspaceId: string;
  projectId: string;
  running: boolean;
  onElement: (text: string) => void;
}) {
  const { t } = useTranslation("projects");
  const [shown, setShown] = useState<Panel>("preview");
  const [seen, setSeen] = useState<Set<Panel>>(new Set(["preview"]));
  const show = (panel: Panel) => {
    setShown(panel);
    if (!seen.has(panel)) setSeen(new Set([...seen, panel]));
  };
  return (
    <aside className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex h-11 flex-none items-center gap-2 border-b border-line px-3">
        <div className="seg">
          {panels.map((panel) => (
            <button
              key={panel}
              type="button"
              aria-pressed={shown === panel}
              className={cn(shown === panel && "on")}
              onClick={() => show(panel)}
            >
              {t(`code.panels.${panel}`)}
            </button>
          ))}
        </div>
      </div>
      {running ? (
        <div className="relative min-h-0 flex-1">
          {seen.has("preview") ? (
            <div
              className={cn(
                "absolute inset-0 flex flex-col",
                shown !== "preview" && "hidden",
              )}
            >
              <BrowserView
                workspaceId={workspaceId}
                projectId={projectId}
                onElement={onElement}
              />
            </div>
          ) : null}
          {seen.has("terminal") ? (
            <div
              className={cn(
                "absolute inset-0",
                shown !== "terminal" && "hidden",
              )}
            >
              <TerminalView
                workspaceId={workspaceId}
                projectId={projectId}
                visible={shown === "terminal"}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="t3 p-4 text-sm">{t("code.stopped")}</p>
      )}
    </aside>
  );
}
