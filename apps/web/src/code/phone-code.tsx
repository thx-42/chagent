import type { Project, ProjectSession } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ComposerInboxContext,
  createComposerInbox,
} from "../chat/composer-inbox.ts";
import { cn } from "../lib/cn.ts";
import type { Target } from "./code-space.tsx";
import { ProjectChat } from "./project-chat.tsx";
import { SessionInbox } from "./session-inbox.tsx";
import { SessionPanels } from "./session-panels.tsx";
import { SessionView } from "./session-view.tsx";

type Pane = "sessions" | "chat" | "review";
const panes: readonly Pane[] = ["sessions", "chat", "review"];

/**
 * The code space on a phone: one pane at a time, sessions, conversation, then
 * the review and the page. No editor and no terminal there (D-185).
 */
export function PhoneCode({
  workspaceId,
  target,
  onOpen,
  onProject,
  onNew,
}: {
  workspaceId: string;
  target: Target | undefined;
  onOpen: (session: ProjectSession) => void;
  onProject: (project: Project) => void;
  onNew: (project: Project) => void;
}) {
  const session = target?.session;
  const { t } = useTranslation("projects");
  const [shown, setShown] = useState<Pane>(
    session === undefined ? "sessions" : "chat",
  );
  const [inbox] = useState(createComposerInbox);
  return (
    <ComposerInboxContext.Provider value={inbox}>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="seg m-2 self-stretch">
          {panes.map((pane) => (
            <button
              key={pane}
              type="button"
              aria-pressed={shown === pane}
              className={cn("flex-1", shown === pane && "on")}
              onClick={() => setShown(pane)}
            >
              {t(`code.phone.${pane}`)}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          {shown === "sessions" ? (
            <SessionInbox
              workspaceId={workspaceId}
              activeId={session?.id}
              activeProjectId={
                session === undefined ? target?.project.id : undefined
              }
              onOpen={(next) => {
                onOpen(next);
                setShown("chat");
              }}
              onProject={(next) => {
                onProject(next);
                setShown("chat");
              }}
              onNew={onNew}
            />
          ) : target === undefined ? (
            <p className="t3 p-6 text-sm">{t("code.pick")}</p>
          ) : shown === "chat" ? (
            session === undefined ? (
              <ProjectChat workspaceId={workspaceId} project={target.project} />
            ) : (
              <SessionView
                workspaceId={workspaceId}
                session={session}
                onNext={(next) => {
                  onOpen(next);
                  setShown("chat");
                }}
              />
            )
          ) : (
            <SessionPanels
              key={session?.id ?? target.project.id}
              workspaceId={workspaceId}
              projectId={target.project.id}
              session={session}
              running={target.project.state === "running"}
              phone
              onElement={(text, label) => inbox.attach({ label, text })}
            />
          )}
        </div>
      </div>
    </ComposerInboxContext.Provider>
  );
}
