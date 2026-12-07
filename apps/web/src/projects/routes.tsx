import { type AnyRoute, createRoute, useParams } from "@tanstack/react-router";
import { ProjectsPage } from "./projects-page.tsx";

function ProjectsRoute() {
  const { workspaceId } = useParams({ strict: false });
  if (workspaceId === undefined) return null;
  return <ProjectsPage workspaceId={workspaceId} />;
}

/** The workspace's projects, inside the app. */
export function projectsRoute<Parent extends AnyRoute>(parent: Parent) {
  return createRoute({
    getParentRoute: () => parent,
    path: "/w/$workspaceId/projects",
    component: ProjectsRoute,
  });
}
