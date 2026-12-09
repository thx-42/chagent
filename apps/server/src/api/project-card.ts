import {
  acceptedProjectCardSchema,
  createProjectSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import {
  acceptProjectCard,
  type ProjectCardDeps,
} from "./project-card-flow.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** The projects agents propose in a chat, as a human accepts them. */
export function projectCardRoutes(deps: ProjectCardDeps) {
  return new Hono<SessionEnv>().post(
    "/workspaces/:workspaceId/project-cards/:messageId",
    jsonBody(createProjectSchema),
    async (context) => {
      const userId = context.var.userId;
      const { workspaceId } = requireMember(
        deps.db,
        userId,
        context.req.param("workspaceId"),
      );
      const accepted = await acceptProjectCard(deps, {
        userId,
        workspaceId,
        messageId: context.req.param("messageId"),
        body: context.req.valid("json"),
      });
      return context.json(acceptedProjectCardSchema.parse(accepted), 201);
    },
  );
}
