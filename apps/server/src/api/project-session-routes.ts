import {
  createProjectSessionSchema,
  endProjectSessionSchema,
  type ProjectSession,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { endSession, sessionsOf } from "../projects/project-sessions.ts";
import { createSession } from "../projects/session-create.ts";
import {
  dropSessionWorktree,
  mergeSession,
  reviewSession,
} from "../projects/session-merge.ts";
import { projectLink, requireRunning } from "./project-files-routes.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type Links = Pick<MachineLinks, "of">;
type Resolve = (context: Context<SessionEnv>) => string;

const base = "/workspaces/:workspaceId/projects/:projectId/sessions";

/** The session named in the path, among the project's. */
function sessionIn(
  db: Database,
  projectId: string,
  id: string,
): ProjectSession {
  const found = sessionsOf(db, projectId).find((entry) => entry.id === id);
  if (found === undefined)
    throw new AppError("NOT_FOUND", "api:errors.notFound");
  return found;
}

/** A project's sessions (D-172): list, open, review, merge, close. */
export function projectSessionRoutes(
  db: Database,
  links: Links | undefined,
  ids: { workspaceOf: Resolve; projectIdOf: Resolve },
) {
  const running = (context: Context<SessionEnv>) => {
    const projectId = ids.projectIdOf(context);
    requireRunning(db, projectId);
    return { projectId, link: projectLink(db, links, projectId) };
  };
  /** The session of the path, still at work: an ended one has no worktree left. */
  const named = (context: Context<SessionEnv>) => {
    const { projectId, link } = running(context);
    const session = sessionIn(
      db,
      projectId,
      context.req.param("sessionId") ?? "",
    );
    if (session.state !== "active") {
      throw new AppError("SESSION_ENDED", "projects:errors.sessionEnded");
    }
    return { link, session };
  };
  return new Hono<SessionEnv>()
    .get(base, (context) =>
      context.json({ sessions: sessionsOf(db, ids.projectIdOf(context)) }),
    )
    .post(base, jsonBody(createProjectSessionSchema), async (context) => {
      const { projectId, link } = running(context);
      const who = {
        userId: context.var.userId,
        workspaceId: ids.workspaceOf(context),
        projectId,
      };
      const created = await createSession(
        db,
        link,
        who,
        context.req.valid("json"),
      );
      return context.json(created, 201);
    })
    .get(`${base}/:sessionId/review`, async (context) => {
      const { link, session } = named(context);
      return context.json(await reviewSession(link, session));
    })
    .post(
      `${base}/:sessionId/merge`,
      jsonBody(endProjectSessionSchema),
      async (context) => {
        const { link, session } = named(context);
        await mergeSession(link, session, context.req.valid("json").dropBranch);
        endSession(db, session.id, "merged", new Date());
        return context.body(null, 204);
      },
    )
    .post(
      `${base}/:sessionId/close`,
      jsonBody(endProjectSessionSchema),
      async (context) => {
        const { link, session } = named(context);
        if (session.branch !== null) {
          await dropSessionWorktree(
            link,
            session,
            context.req.valid("json").dropBranch,
          );
        }
        endSession(db, session.id, "closed", new Date());
        return context.body(null, 204);
      },
    );
}
