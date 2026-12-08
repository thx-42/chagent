import type { ProjectSession } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { BrowserView } from "../projects/ide/browser-panel.tsx";
import { SessionDiff } from "./session-diff.tsx";
import { SessionEditor } from "./session-editor.tsx";
import { SessionTerminal } from "./session-terminal.tsx";

type Panel = "diff" | "preview" | "editor" | "terminal";
const panels: readonly Panel[] = ["diff", "preview", "editor", "terminal"];

/** The tabs of the right column; a phone has the review and the page only. */
function PanelTabs({
  shown,
  phone,
  onShow,
}: {
  shown: Panel;
  phone: boolean;
  onShow: (panel: Panel) => void;
}) {
  const { t } = useTranslation("projects");
  const offered = phone
    ? panels.filter((p) => p === "diff" || p === "preview")
    : panels;
  return (
    <div className="flex h-11 flex-none items-center gap-2 border-b border-line px-3">
      <div className="seg">
        {offered.map((panel) => (
          <button
            key={panel}
            type="button"
            aria-pressed={shown === panel}
            className={cn(shown === panel && "on")}
            onClick={() => onShow(panel)}
          >
            {t(`code.panels.${panel}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * What sits beside a session: the project's page (pointable) and its
 * terminal. Each mounts on its first showing and then stays, so the page
 * and the shell keep their state while the other is shown.
 */
export function SessionPanels({
  workspaceId,
  session,
  running,
  phone = false,
  onElement,
}: {
  workspaceId: string;
  session: ProjectSession;
  running: boolean;
  /** On a phone: the review and the page only, no editor or terminal. */
  phone?: boolean;
  onElement: (text: string, label: string) => void;
}) {
  const { t } = useTranslation("projects");
  const projectId = session.projectId;
  const [shown, setShown] = useState<Panel>("diff");
  const [seen, setSeen] = useState<Set<Panel>>(new Set(["diff"]));
  const show = (panel: Panel) => {
    setShown(panel);
    if (!seen.has(panel)) setSeen(new Set([...seen, panel]));
  };
  return (
    <aside className="flex h-full min-h-0 flex-col bg-panel">
      <PanelTabs shown={shown} phone={phone} onShow={show} />
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          shown !== "diff" && "hidden",
        )}
      >
        <SessionDiff
          workspaceId={workspaceId}
          session={session}
          active={shown === "diff"}
        />
      </div>
      {shown === "diff" ? null : running ? (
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
          {seen.has("editor") ? (
            <div
              className={cn("absolute inset-0", shown !== "editor" && "hidden")}
            >
              <SessionEditor workspaceId={workspaceId} session={session} />
            </div>
          ) : null}
          {seen.has("terminal") ? (
            <div
              className={cn(
                "absolute inset-0",
                shown !== "terminal" && "hidden",
              )}
            >
              <SessionTerminal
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
