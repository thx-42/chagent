import { createProjectSchema, updateProjectSchema } from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import {
  createProject,
  projectOf,
  projectsOf,
  updateProject,
} from "../projects/project-store.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const base = "/workspaces/:workspaceId";

/** A workspace's projects: repositories and their future environments (14a). */
export function projectRoutes(db: Database) {
  const workspaceOf = (context: Context<SessionEnv>) => {
    const workspaceId = context.req.param("workspaceId");
    if (!workspaceId) throw new AppError("NOT_FOUND", "api:errors.notFound");
    return requireMember(db, context.var.userId, workspaceId).workspaceId;
  };
  return new Hono<SessionEnv>()
    .get(`${base}/projects`, (context) =>
      context.json({ projects: projectsOf(db, workspaceOf(context)) }),
    )
    .post(`${base}/projects`, jsonBody(createProjectSchema), (context) => {
      const workspaceId = workspaceOf(context);
      const created = createProject(db, workspaceId, context.req.valid("json"));
      return context.json(created, 201);
    })
    .get(`${base}/projects/:projectId`, (context) =>
      context.json(
        projectOf(db, workspaceOf(context), context.req.param("projectId")),
      ),
    )
    .patch(
      `${base}/projects/:projectId`,
      jsonBody(updateProjectSchema),
      (context) => {
        const workspaceId = workspaceOf(context);
        const updated = updateProject(
          db,
          workspaceId,
          context.req.param("projectId"),
          context.req.valid("json"),
        );
        return context.json(updated);
      },
    );
}
