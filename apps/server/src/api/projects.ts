import {
  createProjectSchema,
  deleteProjectSchema,
  updateProjectSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { SpawnerLink } from "../computers/link.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import {
  archiveProject,
  deleteProject,
  restoreProject,
} from "../projects/project-life.ts";
import { startProject, stopProject } from "../projects/project-power.ts";
import {
  createProject,
  projectOf,
  projectsOf,
  updateProject,
} from "../projects/project-store.ts";
import { projectFileRoutes } from "./project-files-routes.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const base = "/workspaces/:workspaceId";

type Link = Pick<SpawnerLink, "request" | "connected">;
type WorkspaceOf = (context: Context<SessionEnv>) => string;
type ProjectIdOf = (context: Context<SessionEnv>) => string;

function requireLink(link: Link | undefined): Link {
  if (link) return link;
  throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
}

function workspaceResolver(db: Database): WorkspaceOf {
  return (context) => {
    const workspaceId = context.req.param("workspaceId");
    if (!workspaceId) throw new AppError("NOT_FOUND", "api:errors.notFound");
    return requireMember(db, context.var.userId, workspaceId).workspaceId;
  };
}

function projectResolver(db: Database, workspaceOf: WorkspaceOf): ProjectIdOf {
  return (context) => {
    const projectId = context.req.param("projectId");
    if (!projectId) throw new AppError("NOT_FOUND", "api:errors.notFound");
    projectOf(db, workspaceOf(context), projectId);
    return projectId;
  };
}

/** Archiving, restoring and deleting a project (D-137). */
function lifeRoutes(
  db: Database,
  spawner: Link | undefined,
  projectIdOf: ProjectIdOf,
) {
  return new Hono<SessionEnv>()
    .post(`${base}/projects/:projectId/archive`, async (context) => {
      const projectId = projectIdOf(context);
      return context.json({
        project: await archiveProject(db, requireLink(spawner), projectId),
      });
    })
    .post(`${base}/projects/:projectId/restore`, (context) => {
      const projectId = projectIdOf(context);
      return context.json({ project: restoreProject(db, projectId) });
    })
    .delete(
      `${base}/projects/:projectId`,
      jsonBody(deleteProjectSchema),
      async (context) => {
        const projectId = projectIdOf(context);
        await deleteProject(
          db,
          requireLink(spawner),
          projectId,
          context.req.valid("json").confirm,
        );
        return context.body(null, 204);
      },
    );
}

/** A workspace's projects: repositories and their future environments (14a). */
export function projectRoutes(db: Database, spawner?: Link) {
  const workspaceOf = workspaceResolver(db);
  const projectIdOf = projectResolver(db, workspaceOf);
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
    )
    .post(`${base}/projects/:projectId/start`, async (context) => {
      const projectId = projectIdOf(context);
      return context.json({
        project: await startProject(db, requireLink(spawner), projectId),
      });
    })
    .post(`${base}/projects/:projectId/stop`, async (context) => {
      const projectId = projectIdOf(context);
      return context.json({
        project: await stopProject(db, requireLink(spawner), projectId),
      });
    })
    .route("/", lifeRoutes(db, spawner, projectIdOf))
    .route("/", projectFileRoutes(db, spawner, projectIdOf));
}
