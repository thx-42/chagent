import { ProjectsPage } from "../projects/projects-page.tsx";
import { ProjectChat } from "./project-chat.tsx";
import { ProjectOverview } from "./project-overview.tsx";
import { SessionView } from "./session-view.tsx";
import type { CodeNav, Target } from "./target.ts";

/** The middle of the code space: all projects, one of them, or a conversation. */
export function CodeMain({
  workspaceId,
  target,
  nav,
}: {
  workspaceId: string;
  target: Target | undefined;
  nav: CodeNav;
}) {
  if (target === undefined) return <ProjectsPage workspaceId={workspaceId} />;
  if (target.view === "overview") {
    return (
      <ProjectOverview
        key={target.project.id}
        workspaceId={workspaceId}
        project={target.project}
        nav={nav}
      />
    );
  }
  if (target.view === "chat") {
    return <ProjectChat workspaceId={workspaceId} project={target.project} />;
  }
  return (
    <SessionView
      workspaceId={workspaceId}
      session={target.session}
      onNext={nav.onOpen}
    />
  );
}
