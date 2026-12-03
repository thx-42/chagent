import {
  createWorkspaceSchema,
  type Me,
  type Workspace,
} from "@chagent/shared";
import { asc, eq, getTableColumns } from "drizzle-orm";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { member, user, workspace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const { createdAt: _, ...columns } = getTableColumns(workspace);

function me(db: Database, userId: string): Me {
  const account = db.select().from(user).where(eq(user.id, userId)).get();
  if (!account) {
    throw new AppError("UNAUTHENTICATED", "Connectez-vous pour continuer.");
  }
  const workspaces = db
    .select(columns)
    .from(workspace)
    .innerJoin(member, eq(member.workspaceId, workspace.id))
    .where(eq(member.userId, userId))
    .orderBy(asc(workspace.id))
    .all();
  const { id, handle, name: displayName } = account;
  return { user: { id, handle, displayName }, workspaces };
}

export function workspaceRoutes(db: Database) {
  return new Hono<SessionEnv>()
    .get("/me", (context) => context.json(me(db, context.var.userId)))
    .post("/workspaces", jsonBody(createWorkspaceSchema), (context) => {
      const created: Workspace = {
        id: newId(),
        ...context.req.valid("json"),
      };
      db.transaction((tx) => {
        tx.insert(workspace)
          .values({ ...created, createdAt: new Date() })
          .run();
        tx.insert(member)
          .values({
            id: newId(),
            workspaceId: created.id,
            userId: context.var.userId,
            role: "owner",
          })
          .run();
      });
      return context.json(created, 201);
    });
}
