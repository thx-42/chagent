import { uiActionSchema } from "@chagent/shared";
import { Hono } from "hono";
import { loadPage, pageDocument, pagePolicy } from "../chat/html-page.ts";
import { sendUiAction } from "../chat/ui-action.ts";
import type { Database } from "../db/database.ts";
import type { RunService } from "../runs/service.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** Interfaces agents show (D-047): their actions, and generated pages. */
export function uiActionRoutes(db: Database, runs: RunService) {
  return new Hono<SessionEnv>()
    .post("/messages/:id/ui-action", jsonBody(uiActionSchema), (context) => {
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
    })
    .get("/messages/:id/page", (context) => {
      const card = loadPage(db, {
        userId: context.var.userId,
        messageId: context.req.param("id"),
      });
      return context.html(pageDocument(card), 200, {
        "content-security-policy": pagePolicy,
        "x-frame-options": "SAMEORIGIN",
        "cache-control": "private, no-store",
      });
    });
}
