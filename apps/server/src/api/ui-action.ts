import { uiActionSchema } from "@chagent/shared";
import { Hono } from "hono";
import { sendUiAction } from "../chat/ui-action.ts";
import type { Database } from "../db/database.ts";
import type { RunService } from "../runs/service.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** A button pressed in an agent's interface becomes the person's reply (D-047). */
export function uiActionRoutes(db: Database, runs: RunService) {
  return new Hono<SessionEnv>().post(
    "/messages/:id/ui-action",
    jsonBody(uiActionSchema),
    (context) => {
      const { posted, workspaceId, threadId } = sendUiAction(db, {
        userId: context.var.userId,
        messageId: context.req.param("id"),
        action: context.req.valid("json"),
      });
      runs.signals.notify(workspaceId);
      runs.respond(threadId, {
        messageId: posted.id,
        bodyMd: posted.bodyMd,
        userId: context.var.userId,
      });
      return context.json(posted, 201);
    },
  );
}
