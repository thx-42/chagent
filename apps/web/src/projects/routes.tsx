import {
  type AnyRoute,
  createRoute,
  Navigate,
  useParams,
} from "@tanstack/react-router";
import { ProjectsPage } from "./projects-page.tsx";

function ProjectsRoute() {
  const { workspaceId } = useParams({ strict: false });
  if (workspaceId === undefined) return null;
  return <ProjectsPage workspaceId={workspaceId} />;
}

/**
 * The old address of a project's IDE: the code space replaces it (D-185),
 * so links made before still lead somewhere.
 */
function IdeRoute() {
  const { workspaceId, projectId } = useParams({ strict: false });
  if (workspaceId === undefined || projectId === undefined) return null;
  return (
    <Navigate
      to="/w/$workspaceId/code"
      params={{ workspaceId }}
      search={{ project: projectId }}
      replace
    />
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
