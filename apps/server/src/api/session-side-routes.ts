import type { Context } from "hono";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import type { GitAccess } from "../projects/git-access.ts";
import type { SessionEnv } from "./session.ts";
import { sessionCheckpointRoutes } from "./session-checkpoint-routes.ts";
import { sessionNextRoute } from "./session-next-route.ts";
import { sessionResponderRoutes } from "./session-responder-routes.ts";
import { sessionReviewRoutes } from "./session-review-routes.ts";

/** What a person does with a session beside its life: who answers, go back, review (D-175 to D-178). */
export function sessionSideRoutes(
  db: Database,
  links: Pick<MachineLinks, "of"> | undefined,
  gitAccess: GitAccess | undefined,
  ids: {
    workspaceOf: (context: Context<SessionEnv>) => string;
    projectIdOf: (context: Context<SessionEnv>) => string;
  },
) {
  return new Hono<SessionEnv>()
    .route("/", sessionResponderRoutes(db, ids))
    .route("/", sessionCheckpointRoutes(db, links, ids))
    .route("/", sessionReviewRoutes(db, links, gitAccess, ids))
    .route("/", sessionNextRoute(db, links, ids));
}
