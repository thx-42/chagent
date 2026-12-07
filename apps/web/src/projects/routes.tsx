import { type AnyRoute, createRoute, useParams } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ProjectsPage } from "./projects-page.tsx";

// Monaco is heavy: the IDE loads only when a project is opened.
const IdePage = lazy(() => import("./ide/ide-page.tsx"));

function ProjectsRoute() {
  const { workspaceId } = useParams({ strict: false });
  if (workspaceId === undefined) return null;
  return <ProjectsPage workspaceId={workspaceId} />;
}

function IdeRoute() {
  const { workspaceId, projectId } = useParams({ strict: false });
  if (workspaceId === undefined || projectId === undefined) return null;
  return (
    <Suspense fallback={null}>
      <IdePage workspaceId={workspaceId} projectId={projectId} />
    </Suspense>
  );
}

/** The workspace's projects, and the IDE of one of them, inside the app. */
export function projectsRoute<Parent extends AnyRoute>(parent: Parent) {
  const list = createRoute({
    getParentRoute: () => parent,
    path: "/w/$workspaceId/projects",
    component: ProjectsRoute,
  });
  const ide = createRoute({
    getParentRoute: () => parent,
    path: "/w/$workspaceId/projects/$projectId",
    component: IdeRoute,
  });
  return [list, ide] as const;
}
