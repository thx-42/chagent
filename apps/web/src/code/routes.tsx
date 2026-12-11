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
  view: z.literal("chat").optional().catch(undefined),
});

function CodeRoute() {
  const { workspaceId } = useParams({ strict: false });
  const { project, session, view } = useSearch({ strict: false }) as z.infer<
    typeof searchSchema
  >;
  if (workspaceId === undefined) return null;
  return (
    <CodeSpace
      workspaceId={workspaceId}
      projectId={project}
      sessionId={session}
      chat={view === "chat"}
    />
  );
}

/** The code mode's page: the projects, one of them, or one of its sessions (D-218). */
export function codeRoute<Parent extends AnyRoute>(parent: Parent) {
  return createRoute({
    getParentRoute: () => parent,
    path: "/w/$workspaceId/code",
    validateSearch: (search) => searchSchema.parse(search),
    component: CodeRoute,
  });
}
