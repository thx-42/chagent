import {
  createGroupSchema,
  setPlaceSchema,
  updateGroupSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import {
  createGroup,
  deleteGroup,
  readOrg,
  setPlace,
  updateGroup,
} from "../org/org-store.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/**
 * A workspace's org chart: where each agent stands, its groups (D-129). Any
 * human of the workspace arranges it; every answer is the whole chart.
 */
export function orgRoutes(db: Database) {
  const base = "/workspaces/:workspaceId/org";
  const member = (userId: string, workspaceId: string) =>
    requireMember(db, userId, workspaceId).workspaceId;
  return new Hono<SessionEnv>()
    .get(base, (context) => {
      const ws = member(context.var.userId, context.req.param("workspaceId"));
      return context.json(readOrg(db, ws));
    })
    .put(`${base}/places/:memberId`, jsonBody(setPlaceSchema), (context) => {
      const ws = member(context.var.userId, context.req.param("workspaceId"));
      setPlace(
        db,
        ws,
        context.req.param("memberId"),
        context.req.valid("json"),
      );
      return context.json(readOrg(db, ws));
    })
    .post(`${base}/groups`, jsonBody(createGroupSchema), (context) => {
      const ws = member(context.var.userId, context.req.param("workspaceId"));
      createGroup(db, ws, context.req.valid("json"));
      return context.json(readOrg(db, ws), 201);
    })
    .patch(
      `${base}/groups/:groupId`,
      jsonBody(updateGroupSchema),
      (context) => {
        const ws = member(context.var.userId, context.req.param("workspaceId"));
        updateGroup(
          db,
          ws,
          context.req.param("groupId"),
          context.req.valid("json"),
        );
        return context.json(readOrg(db, ws));
      },
    )
    .delete(`${base}/groups/:groupId`, (context) => {
      const ws = member(context.var.userId, context.req.param("workspaceId"));
      deleteGroup(db, ws, context.req.param("groupId"));
      return context.json(readOrg(db, ws));
    });
}
