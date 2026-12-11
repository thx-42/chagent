import type { Project, ProjectSession } from "@felis/shared";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Group,
  Panel,
  Separator,
  useDefaultLayout,
  usePanelRef,
} from "react-resizable-panels";
import {
  ComposerInboxContext,
  createComposerInbox,
} from "../chat/composer-inbox.ts";
import { cn } from "../lib/cn.ts";
import { useProjects } from "../projects/queries.ts";
import { CodeBar } from "./code-bar.tsx";
import { NewSessionDialog } from "./new-session-dialog.tsx";
import { PhoneCode } from "./phone-code.tsx";
import { ProjectChat } from "./project-chat.tsx";
import { SessionInbox } from "./session-inbox.tsx";
import { SessionPanels } from "./session-panels.tsx";
import { SessionView } from "./session-view.tsx";
import { useProjectSessions } from "./sessions-queries.ts";
import { useWide } from "./use-wide.ts";

const handle =
  "w-px flex-none bg-line transition-colors hover:bg-accent data-[separator=active]:bg-accent";

/** The session asked for, found in its project's list. */
function useSession(
  workspaceId: string,
  projectId: string | undefined,
  id: string | undefined,
): ProjectSession | undefined {
  const list = useProjectSessions(workspaceId, projectId ?? "").data;
  return projectId === undefined ? undefined : list?.find((s) => s.id === id);
}

/** Folds or unfolds a panel; a collapsed one comes back at its last size. */
function toggle(panel: ReturnType<typeof usePanelRef>): void {
  const handle = panel.current;
  if (handle === null) return;
  if (handle.isCollapsed()) handle.expand();
  else handle.collapse();
}

/** Ctrl or Cmd + B folds the sessions, with Alt the right column (VS Code's own). */
function useFoldShortcuts(
  inbox: ReturnType<typeof usePanelRef>,
  side: ReturnType<typeof usePanelRef>,
) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "b"
      ) {
        return;
      }
      event.preventDefault();
      toggle(event.altKey ? side : inbox);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inbox, side]);
}

type Refs = {
  inbox: ReturnType<typeof usePanelRef>;
  side: ReturnType<typeof usePanelRef>;
};

/** What the code space shows: a session of a project, or the project itself. */
export type Target = { project: Project; session: ProjectSession | undefined };

/** The three resizable columns; the layout is kept between visits. */
function Panels({
  workspaceId,
  target,
  refs,
  onOpen,
  onProject,
  onNew,
}: {
  workspaceId: string;
  target: Target | undefined;
  refs: Refs;
  onOpen: (session: ProjectSession) => void;
  onProject: (project: Project) => void;
  onNew: (project: Project) => void;
}) {
  const { t } = useTranslation("projects");
  const [inbox] = useState(createComposerInbox);
  const layout = useDefaultLayout({
    id: "felis-code-space",
    storage: localStorage,
  });
  return (
    <ComposerInboxContext.Provider value={inbox}>
      <Group
        orientation="horizontal"
        defaultLayout={layout.defaultLayout}
        onLayoutChanged={layout.onLayoutChanged}
        className="min-h-0 flex-1"
      >
        <Panel
          id="inbox"
          panelRef={refs.inbox}
          defaultSize="20"
          minSize="14"
          maxSize="35"
          collapsible
          collapsedSize="0"
        >
          <SessionInbox
            workspaceId={workspaceId}
            activeId={target?.session?.id}
            activeProjectId={
              target?.session === undefined ? target?.project.id : undefined
            }
            onOpen={onOpen}
            onProject={onProject}
            onNew={onNew}
          />
        </Panel>
        <Separator className={cn(handle)} />
        <Panel id="session" minSize="25">
          {target === undefined ? (
            <p className="t3 p-6 text-sm">{t("code.pick")}</p>
          ) : target.session === undefined ? (
            <ProjectChat workspaceId={workspaceId} project={target.project} />
          ) : (
            <SessionView
              workspaceId={workspaceId}
              session={target.session}
              onNext={onOpen}
            />
          )}
        </Panel>
        <Separator className={cn(handle)} />
        <Panel
          id="side"
          panelRef={refs.side}
          defaultSize="38"
          minSize="20"
          maxSize="65"
          collapsible
          collapsedSize="0"
        >
          {target === undefined ? null : (
            <SessionPanels
              key={target.session?.id ?? target.project.id}
              workspaceId={workspaceId}
              projectId={target.project.id}
              session={target.session}
              running={target.project.state === "running"}
              onElement={(text, label) => inbox.attach({ label, text })}
            />
          )}
        </Panel>
      </Group>
    </ComposerInboxContext.Provider>
  );
}

/**
 * The code mode (R1): sessions of every project on the left, the open
 * session's conversation in the middle, its page and terminal on the right.
 * Every edge is dragged, double-clicked to go back, and the layout is kept.
 * A page of the workspace like the others (D-217).
 */
export function CodeSpace({
  workspaceId,
  projectId,
  sessionId,
}: {
  workspaceId: string;
  projectId: string | undefined;
  sessionId: string | undefined;
}) {
  const navigate = useNavigate();
  const projects = useProjects(workspaceId).data?.projects ?? [];
  const session = useSession(workspaceId, projectId, sessionId);
  const project = projects.find((entry) => entry.id === projectId);
  const target: Target | undefined =
    project === undefined ? undefined : { project, session };
  const [creating, setCreating] = useState<Project | null>(null);
  const inboxPanel = usePanelRef();
  const sidePanel = usePanelRef();
  const wide = useWide();
  useFoldShortcuts(inboxPanel, sidePanel);
  const go = (search: { project: string; session?: string }) =>
    void navigate({
      to: "/w/$workspaceId/code",
      params: { workspaceId },
      search,
    });
  const open = (next: ProjectSession) =>
    go({ project: next.projectId, session: next.id });
  const openProject = (next: Project) => go({ project: next.id });
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg text-ink">
      <CodeBar
        workspaceId={workspaceId}
        folds={wide}
        onFoldInbox={() => toggle(inboxPanel)}
        onFoldSide={() => toggle(sidePanel)}
      />
      {wide ? (
        <Panels
          workspaceId={workspaceId}
          target={target}
          refs={{ inbox: inboxPanel, side: sidePanel }}
          onOpen={open}
          onProject={openProject}
          onNew={setCreating}
        />
      ) : (
        <PhoneCode
          workspaceId={workspaceId}
          target={target}
          onOpen={open}
          onProject={openProject}
          onNew={setCreating}
        />
      )}
      {creating === null ? null : (
        <NewSessionDialog
          workspaceId={workspaceId}
          project={creating}
          onClose={() => setCreating(null)}
          onCreated={(created) => {
            setCreating(null);
            open(created);
          }}
        />
      )}
    </div>
  );
}
