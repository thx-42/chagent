import { Hono } from "hono";
import { csrf } from "hono/csrf";
import type { Auth } from "../auth/auth.ts";
import type { Database } from "../db/database.ts";
import { agentRoutes } from "./agents.ts";
import { requireUser, type SessionEnv } from "./session.ts";
import { workspaceRoutes } from "./workspaces.ts";

export type ApiDeps = {
  auth: Auth;
  db: Database;
  origin: string;
  dataDir: string;
};

/** Everything under /api that needs a signed-in user. */
export function apiRoutes({ auth, db, origin, dataDir }: ApiDeps) {
  return new Hono<SessionEnv>()
    .use(csrf({ origin }))
    .use(requireUser(auth))
    .route("/", workspaceRoutes(db))
    .route("/", agentRoutes(db, dataDir));
}
