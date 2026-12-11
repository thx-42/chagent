import type { Project, ProjectSession } from "@felis/shared";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { usePanelRef } from "react-resizable-panels";
import { useProjects } from "../projects/queries.ts";
import { CodeBar } from "./code-bar.tsx";
import { CodePanels } from "./code-panels.tsx";
import { PhoneCode } from "./phone-code.tsx";
import { useProjectSessions } from "./sessions-queries.ts";
import type { CodeNav, Target } from "./target.ts";
import { useWide } from "./use-wide.ts";

type Search = {
  project?: string;
  session?: string;
  view?: "chat" | "new";
  card?: string;
};

/** The project asked for, and what of it. */
function useTarget(workspaceId: string, search: Search): Target | undefined {
  const projects = useProjects(workspaceId).data?.projects;
  const sessions = useProjectSessions(workspaceId, search.project ?? "").data;
  const project = projects?.find((entry) => entry.id === search.project);
  if (project === undefined) return undefined;
  const session = sessions?.find((entry) => entry.id === search.session);
  if (session) return { view: "session", project, session };
  if (search.view === "new") {
    const card = search.card === undefined ? {} : { cardId: search.card };
    return { view: "new", project, session: undefined, ...card };
  }
  if (search.view === "chat") {
    return { view: "chat", project, session: undefined };
  }
  return { view: "overview", project, session: undefined };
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

/** Every move inside the code space is an address, so « back » works. */
function useCodeNav(workspaceId: string): CodeNav {
  const navigate = useNavigate();
  const go = (search: Search) =>
    void navigate({
      to: "/w/$workspaceId/code",
      params: { workspaceId },
      search,
    });
  return {
    onOpen: (next: ProjectSession) =>
      go({ project: next.projectId, session: next.id }),
    onProject: (project) => go({ project: project.id }),
    onChat: (project) => go({ project: project.id, view: "chat" }),
    onNew: (project, cardId) =>
      go({
        project: project.id,
        view: "new",
        ...(cardId === undefined ? {} : { card: cardId }),
      }),
  };
}

/**
 * The code mode (R1): the projects and their sessions on the left; in the
 * middle all of them, one project's figures, or a conversation with its page
 * and terminal on the right. Every edge is dragged and the layout is kept.
 * It takes the place of the workspace's column (D-218).
 */
export function CodeSpace({
  workspaceId,
  projectId,
  sessionId,
  view,
  cardId,
}: {
  workspaceId: string;
  projectId: string | undefined;
  sessionId: string | undefined;
  view: "chat" | "new" | undefined;
  cardId: string | undefined;
}) {
  const target = useTarget(workspaceId, {
    ...(projectId === undefined ? {} : { project: projectId }),
    ...(sessionId === undefined ? {} : { session: sessionId }),
    ...(view === undefined ? {} : { view }),
    ...(cardId === undefined ? {} : { card: cardId }),
  });
  const nav = useCodeNav(workspaceId);
  const inboxPanel = usePanelRef();
  const sidePanel = usePanelRef();
  const wide = useWide();
  useFoldShortcuts(inboxPanel, sidePanel);
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg text-ink">
      <CodeBar
        workspaceId={workspaceId}
        folds={wide}
        sideFold={target?.view === "chat" || target?.view === "session"}
        onFoldInbox={() => toggle(inboxPanel)}
        onFoldSide={() => toggle(sidePanel)}
      />
      {wide ? (
        <CodePanels
          workspaceId={workspaceId}
          target={target}
          refs={{ inbox: inboxPanel, side: sidePanel }}
          nav={nav}
        />
      ) : (
        <PhoneCode workspaceId={workspaceId} target={target} nav={nav} />
      )}
    </div>
  );
}
