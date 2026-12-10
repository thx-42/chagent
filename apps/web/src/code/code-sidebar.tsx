import type { Project, ProjectSession } from "@felis/shared";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { WorkspaceTop } from "../app-views/workspace-top.tsx";
import { useProjects } from "../projects/queries.ts";
import { NewSessionDialog } from "./new-session-dialog.tsx";
import { SessionInbox } from "./session-inbox.tsx";

/** The code mode's column: where the rooms are in a conversation, the projects. */
export function CodeSidebar({
  workspaceId,
  workspaceName,
}: {
  workspaceId: string;
  workspaceName: string;
}) {
  const navigate = useNavigate();
  const search: { project?: unknown; session?: unknown } = useRouterState({
    select: (state) => state.location.search,
  });
  const [creating, setCreating] = useState<Project | null>(null);
  const projects = useProjects(workspaceId).data?.projects ?? [];
  const go = (next: { project: string; session?: string }) =>
    void navigate({
      to: "/w/$workspaceId/code",
      params: { workspaceId },
      search: next,
    });
  const open = (next: ProjectSession) =>
    go({ project: next.projectId, session: next.id });
  const projectId = projects.find((entry) => entry.id === search.project)?.id;
  const sessionId =
    typeof search.session === "string" ? search.session : undefined;
  return (
    <div className="flex min-h-full flex-col bg-panel">
      <WorkspaceTop
        workspaceId={workspaceId}
        name={workspaceName}
        mode="code"
      />
      <SessionInbox
        workspaceId={workspaceId}
        activeId={sessionId}
        activeProjectId={sessionId === undefined ? projectId : undefined}
        onOpen={open}
        onProject={(project) => go({ project: project.id })}
        onNew={setCreating}
      />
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
