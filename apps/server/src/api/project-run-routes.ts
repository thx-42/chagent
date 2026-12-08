import { projectPortsSchema, projectRunCommandSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { project } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { projectPorts } from "../projects/project-ports.ts";
import { detectProjectRunCommand } from "../projects/project-run.ts";
import { projectLink, requireRunning } from "./project-files-routes.ts";
import type { SessionEnv } from "./session.ts";

const base = "/workspaces/:workspaceId";

type Links = Pick<MachineLinks, "of">;
type ProjectIdOf = (context: Context<SessionEnv>) => string;

function ownCommand(db: Database, projectId: string): string | null {
  const row = db
    .select({ runCommand: project.runCommand })
    .from(project)
    .where(eq(project.id, projectId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return row.runCommand;
}

/** « Lancer » and the Ports panel of the IDE (14b). */
export function projectRunRoutes(
  db: Database,
  links: Links | undefined,
  projectIdOf: ProjectIdOf,
) {
  return new Hono<SessionEnv>()
    .get(`${base}/projects/:projectId/run-command`, async (context) => {
      const projectId = projectIdOf(context);
      const own = ownCommand(db, projectId);
      if (own !== null) {
        return context.json(
          projectRunCommandSchema.parse({ command: own, detected: false }),
        );
      }
      requireRunning(db, projectId);
      const command = await detectProjectRunCommand(
        projectLink(db, links, projectId),
        projectId,
      );
      return context.json(
        projectRunCommandSchema.parse({ command, detected: true }),
      );
    })
    .get(`${base}/projects/:projectId/ports`, async (context) => {
      const projectId = projectIdOf(context);
      requireRunning(db, projectId);
      const ports = await projectPorts(
        projectLink(db, links, projectId),
        projectId,
      );
      return context.json(projectPortsSchema.parse({ ports }));
    });
}
