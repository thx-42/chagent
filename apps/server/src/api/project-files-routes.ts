import {
  projectFileSchema,
  projectPathSchema,
  projectSearchSchema,
  projectTreeSchema,
  savedProjectFileSchema,
  saveProjectFileSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import type { SpawnerLink } from "../computers/link.ts";
import type { Database } from "../db/database.ts";
import { project } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import {
  projectTree,
  readProjectFile,
  saveProjectFile,
} from "../projects/project-files.ts";
import { touchProject } from "../projects/project-life.ts";
import { searchProject } from "../projects/project-search.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const base = "/workspaces/:workspaceId";

type Link = Pick<SpawnerLink, "request" | "connected">;
type ProjectIdOf = (context: Context<SessionEnv>) => string;

function requireLink(link: Link | undefined): Link {
  if (link) return link;
  throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
}

function pathOf(context: Context<SessionEnv>): string {
  const parsed = projectPathSchema.safeParse(context.req.query("path"));
  if (!parsed.success) {
    throw new AppError("INVALID_REQUEST", "projects:errors.invalidPath");
  }
  return parsed.data;
}

/** Files live in the container: the project must be running, and any access is activity. */
export function requireRunning(db: Database, projectId: string): void {
  const row = db
    .select({ state: project.state })
    .from(project)
    .where(eq(project.id, projectId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  if (row.state !== "running") {
    throw new AppError("PROJECT_NOT_RUNNING", "projects:errors.notRunning");
  }
  touchProject(db, projectId);
}

/** The IDE's files: the tree, one file, and a save merged with concurrent changes (D-140). */
export function projectFileRoutes(
  db: Database,
  spawner: Link | undefined,
  projectIdOf: ProjectIdOf,
) {
  return new Hono<SessionEnv>()
    .get(`${base}/projects/:projectId/files`, async (context) => {
      const projectId = projectIdOf(context);
      requireRunning(db, projectId);
      const tree = await projectTree(requireLink(spawner), projectId);
      return context.json(projectTreeSchema.parse(tree));
    })
    .get(`${base}/projects/:projectId/files/content`, async (context) => {
      const projectId = projectIdOf(context);
      const path = pathOf(context);
      requireRunning(db, projectId);
      const file = await readProjectFile(requireLink(spawner), projectId, path);
      return context.json(projectFileSchema.parse(file));
    })
    .get(`${base}/projects/:projectId/search`, async (context) => {
      const projectId = projectIdOf(context);
      const query = context.req.query("q") ?? "";
      requireRunning(db, projectId);
      const found = await searchProject(
        requireLink(spawner),
        projectId,
        query,
        {
          caseSensitive: context.req.query("case") === "1",
          regex: context.req.query("regex") === "1",
        },
      );
      return context.json(projectSearchSchema.parse(found));
    })
    .put(
      `${base}/projects/:projectId/files/content`,
      jsonBody(saveProjectFileSchema),
      async (context) => {
        const projectId = projectIdOf(context);
        const path = pathOf(context);
        requireRunning(db, projectId);
        const saved = await saveProjectFile(
          requireLink(spawner),
          projectId,
          path,
          context.req.valid("json"),
        );
        return context.json(savedProjectFileSchema.parse(saved));
      },
    );
}
