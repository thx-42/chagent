import {
  type AnyRoute,
  createRoute,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { z } from "zod";
import { CodeSpace } from "./code-space.tsx";

const searchSchema = z.object({
  project: z.string().optional().catch(undefined),
  session: z.string().optional().catch(undefined),
});

function CodeRoute() {
  const { workspaceId } = useParams({ strict: false });
  const { project, session } = useSearch({ strict: false }) as z.infer<
    typeof searchSchema
  >;
  if (workspaceId === undefined) return null;
  return (
    <CodeSpace
      workspaceId={workspaceId}
      projectId={project}
      sessionId={session}
    />
  );
}

/** The code mode's page: sessions, the open one and its panels (D-185). */
export function codeRoute<Parent extends AnyRoute>(parent: Parent) {
  return createRoute({
    getParentRoute: () => parent,
    path: "/w/$workspaceId/code",
    validateSearch: (search) => searchSchema.parse(search),
    component: CodeRoute,
  });
}
