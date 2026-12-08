import { projectPreviewOpenSchema } from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { Preview } from "../preview/preview.ts";
import { projectOf } from "../projects/project-store.ts";
import { requireRunning } from "./project-files-routes.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type ProjectIdOf = (context: Context<SessionEnv>) => string;
type WorkspaceOf = (context: Context<SessionEnv>) => string;

/** Opens the preview of a port of a running project, for this person (D-170). */
export function projectPreviewRoutes(
  db: Database,
  preview: Preview | undefined,
  ids: { workspaceOf: WorkspaceOf; projectIdOf: ProjectIdOf },
) {
  return new Hono<SessionEnv>().post(
    "/workspaces/:workspaceId/projects/:projectId/preview",
    jsonBody(projectPreviewOpenSchema),
    (context) => {
      if (preview === undefined) {
        throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
      }
      const workspaceId = ids.workspaceOf(context);
      const projectId = ids.projectIdOf(context);
      requireRunning(db, projectId);
      const { machineId } = projectOf(db, workspaceId, projectId);
      return context.json(
        preview.open({
          userId: context.var.userId,
          workspaceId,
          projectId,
          machineId,
          port: context.req.valid("json").port,
        }),
      );
    },
  );
}
