import { projectBrowserPageSchema } from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import {
  openBrowserPage,
  startBrowser,
  stopBrowser,
} from "../projects/project-browser.ts";
import { projectLink } from "./project-files-routes.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const path = "/workspaces/:workspaceId/projects/:projectId/browser";

type Links = Pick<MachineLinks, "of">;
type ProjectIdOf = (context: Context<SessionEnv>) => string;

/** The project's browser in the IDE (D-142): on, off, and the page it shows. */
export function projectBrowserRoutes(
  db: Database,
  links: Links | undefined,
  projectIdOf: ProjectIdOf,
) {
  return new Hono<SessionEnv>()
    .post(path, async (context) => {
      const projectId = projectIdOf(context);
      await startBrowser(db, projectLink(db, links, projectId), projectId);
      return context.body(null, 204);
    })
    .delete(path, async (context) => {
      const projectId = projectIdOf(context);
      await stopBrowser(db, projectLink(db, links, projectId), projectId);
      return context.body(null, 204);
    })
    .post(
      `${path}/navigate`,
      jsonBody(projectBrowserPageSchema),
      async (context) => {
        const projectId = projectIdOf(context);
        await openBrowserPage(
          db,
          projectLink(db, links, projectId),
          projectId,
          context.req.valid("json"),
        );
        return context.body(null, 204);
      },
    );
}
