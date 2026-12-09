import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { nextSession } from "../projects/session-create.ts";
import { projectLink, requireRunning } from "./project-files-routes.ts";
import type { SessionEnv } from "./session.ts";
import { sessionIn } from "./session-responder-routes.ts";

type Resolve = (context: Context<SessionEnv>) => string;

/** « /new » in a session: another one with the same defaults (D-184). */
export function sessionNextRoute(
  db: Database,
  links: Pick<MachineLinks, "of"> | undefined,
  ids: { workspaceOf: Resolve; projectIdOf: Resolve },
) {
  return new Hono<SessionEnv>().post(
    "/workspaces/:workspaceId/projects/:projectId/sessions/:sessionId/next",
    async (context) => {
      const projectId = ids.projectIdOf(context);
      requireRunning(db, projectId);
      const from = sessionIn(
        db,
        projectId,
        context.req.param("sessionId") ?? "",
      );
      const created = await nextSession(
        db,
        projectLink(db, links, projectId),
        {
          userId: context.var.userId,
          workspaceId: ids.workspaceOf(context),
          projectId,
        },
        from,
      );
      return context.json(created, 201);
    },
  );
}
