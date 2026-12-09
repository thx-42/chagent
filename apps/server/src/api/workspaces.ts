import {
  createWorkspaceSchema,
  type Me,
  type Workspace,
} from "@chagent/shared";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { userProfile } from "../profile/avatar.ts";
import { ensureSpace, insertWorkspace, sharedWorkspaces } from "../spaces.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

function me(db: Database, userId: string): Me {
  return {
    user: userProfile(db, userId),
    workspaces: sharedWorkspaces(db, userId),
  };
}

export function workspaceRoutes(db: Database) {
  return new Hono<SessionEnv>()
    .get("/me", (context) => context.json(me(db, context.var.userId)))
    .post("/me/space", (context) =>
      context.json(ensureSpace(db, context.var.userId)),
    )
    .post("/workspaces", jsonBody(createWorkspaceSchema), (context) => {
      const created: Workspace = {
        id: newId(),
        ...context.req.valid("json"),
      };
      db.transaction((tx) => insertWorkspace(tx, created, context.var.userId));
      return context.json(created, 201);
    });
}
