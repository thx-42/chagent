import {
  createProjectSchema,
  deleteProjectSchema,
  updateProjectSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import type { Logger } from "pino";
import type { SpawnerLink } from "../computers/link.ts";
import type { Database } from "../db/database.ts";
import { project } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { MachineInstallDeps } from "../machines/install-on-machine.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import {
  type BoatDeps,
  bringUpBoat,
  deleteBoatProject,
  stopBoat,
} from "../machines/vm/boat-project.ts";
import { requireVmHoursOn } from "../machines/vm/vm-hours.ts";
import { wakeMachine } from "../machines/vm/vm-wake.ts";
import type { GitAccess } from "../projects/git-access.ts";
import type { ProjectAgents } from "../projects/project-agents.ts";
import { projectEnv } from "../projects/project-env.ts";
import {
  archiveBoatProject,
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
import type { createVault } from "../vault/vault.ts";
import { projectAgentRoutes } from "./project-agent-routes.ts";
import { projectBrowserRoutes } from "./project-browser-routes.ts";
import { projectFileRoutes } from "./project-files-routes.ts";
import { projectGitRemoteRoutes } from "./project-git-remote-routes.ts";
import { projectGitRoutes } from "./project-git-routes.ts";
import { projectRunRoutes } from "./project-run-routes.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const base = "/workspaces/:workspaceId";

type Link = Pick<SpawnerLink, "request" | "connected">;
type Links = Pick<MachineLinks, "of">;
type WorkspaceOf = (context: Context<SessionEnv>) => string;
type ProjectIdOf = (context: Context<SessionEnv>) => string;

/** The link of the project's machine; a machine without one is offline. */
function projectLink(
  db: Database,
  links: Links | undefined,
  projectId: string,
): Link {
  if (!links) {
    throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
  }
  const row = db
    .select({ machineId: project.machineId })
    .from(project)
    .where(eq(project.id, projectId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const link = links.of(row.machineId);
  if (!link.connected()) {
    throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
  }
  return link;
}

function projectRowOf(db: Database, projectId: string) {
  const row = db.select().from(project).where(eq(project.id, projectId)).get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return row;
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
  links: Links | undefined,
  projectIdOf: ProjectIdOf,
  boat: BoatDeps | undefined,
) {
  return new Hono<SessionEnv>()
    .post(`${base}/projects/:projectId/archive`, async (context) => {
      const projectId = projectIdOf(context);
      // On boat, the stopped VM keeps the files: no spawner needed.
      const onBoat =
        boat && (await archiveBoatProject(boat, projectId, context.var.userId));
      if (onBoat) return context.json({ project: onBoat });
      return context.json({
        project: await archiveProject(
          db,
          projectLink(db, links, projectId),
          projectId,
        ),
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
        const { confirm } = context.req.valid("json");
        const userId = context.var.userId;
        // On boat, deleting the VM deletes everything: no spawner needed.
        if (
          boat &&
          (await deleteBoatProject(boat, { projectId, confirm, userId }))
        ) {
          return context.body(null, 204);
        }
        await deleteProject(
          db,
          projectLink(db, links, projectId),
          projectId,
          confirm,
        );
        return context.body(null, 204);
      },
    );
}

/** Starting and stopping a project; on boat, its VM with it (D-149). */
function powerRoutes(
  deps: {
    db: Database;
    vault: ReturnType<typeof createVault>;
    links?: Links | undefined;
    logger?: Logger | undefined;
    boat: BoatDeps | undefined;
  },
  workspaceOf: WorkspaceOf,
  projectIdOf: ProjectIdOf,
) {
  const { db, vault, links, logger, boat } = deps;
  return new Hono<SessionEnv>()
    .post(`${base}/projects/:projectId/start`, async (context) => {
      const workspaceId = workspaceOf(context);
      const projectId = projectIdOf(context);
      // The person who clicks opens the variables in their vault (D-155).
      const who = { workspaceId, userId: context.var.userId };
      const row = projectRowOf(db, projectId);
      if (row.state === "stopped" || row.state === "error") {
        // Provider hours are capped before any VM starts or wakes (D-138).
        requireVmHoursOn(db, row.machineId, new Date());
        if (boat) {
          await bringUpBoat(boat, row, who.userId);
          await wakeMachine(boat, row.machineId, who.userId);
        }
      }
      return context.json({
        project: await startProject(
          db,
          projectLink(db, links, projectId),
          projectId,
          {
            env: (variables) =>
              projectEnv({ db, crypto: vault }, who, variables),
            logger,
          },
        ),
      });
    })
    .post(`${base}/projects/:projectId/stop`, async (context) => {
      const projectId = projectIdOf(context);
      const stopped = await stopProject(
        db,
        projectLink(db, links, projectId),
        projectId,
      );
      // Then the boat VM: boat keeps its disk and stops billing (D-136).
      if (boat) await stopBoat(boat, stopped.machineId, context.var.userId);
      return context.json({ project: stopped });
    });
}

/** A workspace's projects: repositories and their future environments (14a). */
export function projectRoutes(deps: {
  db: Database;
  vault: ReturnType<typeof createVault>;
  links?: Links | undefined;
  /** Bringing up a project's boat VM: install, tunnel and provider options. */
  machineInstall?: MachineInstallDeps | undefined;
  gitAccess?: GitAccess | undefined;
  projectAgents?: ProjectAgents | undefined;
  logger?: Logger | undefined;
}) {
  const { db, vault, links, gitAccess, projectAgents, logger } = deps;
  const boat: BoatDeps | undefined = links && {
    db,
    vault,
    logger,
    install: deps.machineInstall ?? {},
    links,
  };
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
    .route("/", powerRoutes({ ...deps, boat }, workspaceOf, projectIdOf))
    .route("/", lifeRoutes(db, links, projectIdOf, boat))
    .route("/", projectFileRoutes(db, links, projectIdOf))
    .route("/", projectGitRoutes(db, links, projectIdOf))
    .route("/", projectRunRoutes(db, links, projectIdOf))
    .route("/", projectBrowserRoutes(db, links, projectIdOf))
    .route("/", projectGitRemoteRoutes(db, links, gitAccess, projectIdOf))
    .route("/", projectAgentRoutes(db, projectAgents, projectIdOf));
}
