import {
  type ProjectSession,
  type SessionResponder,
  sessionResponderSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { sessionsOf, setResponder } from "../projects/project-sessions.ts";
import { requireResponder } from "../projects/session-create.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type Resolve = (context: Context<SessionEnv>) => string;

/** The session named in the path, among the project's. */
export function sessionIn(
  db: Database,
  projectId: string,
  id: string,
): ProjectSession {
  const found = sessionsOf(db, projectId).find((entry) => entry.id === id);
  if (found === undefined)
    throw new AppError("NOT_FOUND", "api:errors.notFound");
  return found;
}

/** Who answers a session from now on (D-175); an ended session answers no more. */
function changeResponder(
  db: Database,
  ids: { projectIdOf: Resolve },
  context: Context<SessionEnv, string, { out: { json: SessionResponder } }>,
): ProjectSession {
  const projectId = ids.projectIdOf(context);
  const id = context.req.param("sessionId") ?? "";
  const session = sessionIn(db, projectId, id);
  if (session.state !== "active") {
    throw new AppError("SESSION_ENDED", "projects:errors.sessionEnded");
  }
  const responder = context.req.valid("json");
  requireResponder(db, session.agentMemberId, responder);
  setResponder(db, id, responder);
  return sessionIn(db, projectId, id);
}

/** Who answers a session from now on (D-175): free to change, until it ends. */
export function sessionResponderRoutes(
  db: Database,
  ids: { projectIdOf: Resolve },
) {
  return new Hono<SessionEnv>().put(
    "/workspaces/:workspaceId/projects/:projectId/sessions/:sessionId/responder",
    jsonBody(sessionResponderSchema),
    (context) => {
      const projectId = ids.projectIdOf(context);
      const id = context.req.param("sessionId") ?? "";
      const session = sessionIn(db, projectId, id);
      if (session.state !== "active") {
        throw new AppError("SESSION_ENDED", "projects:errors.sessionEnded");
      }
      const responder: SessionResponder = context.req.valid("json");
      requireResponder(db, session.agentMemberId, responder);
      setResponder(db, id, responder);
      return context.json(sessionIn(db, projectId, id));
    },
  );
}
