import {
  updateWorkspaceFeaturesSchema,
  workspaceFeaturesSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { codeEnabled, setCodeEnabled } from "../projects/code-feature.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const path = "/workspaces/:ws/features";

/** The optional parts of a workspace: any member reads them, owners change them (D-184). */
export function workspaceFeatureRoutes(db: Database) {
  const seat = (userId: string, workspaceId: string | undefined) => {
    if (!workspaceId) throw new AppError("NOT_FOUND", "api:errors.notFound");
    return { workspaceId, member: requireMember(db, userId, workspaceId) };
  };
  return new Hono<SessionEnv>()
    .get(path, (context) => {
      const { workspaceId } = seat(context.var.userId, context.req.param("ws"));
      return context.json(
        workspaceFeaturesSchema.parse({ code: codeEnabled(db, workspaceId) }),
      );
    })
    .put(path, jsonBody(updateWorkspaceFeaturesSchema), (context) => {
      const { workspaceId, member } = seat(
        context.var.userId,
        context.req.param("ws"),
      );
      if (member.role !== "owner") {
        throw new AppError("FORBIDDEN", "api:errors.featuresOwnersOnly");
      }
      setCodeEnabled(db, workspaceId, context.req.valid("json").code);
      return context.json(
        workspaceFeaturesSchema.parse({ code: codeEnabled(db, workspaceId) }),
      );
    });
}
