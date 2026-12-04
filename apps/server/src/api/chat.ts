import {
  createThreadSchema,
  markReadSchema,
  postMessageSchema,
  toolDecisionSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import { listDms, openDm } from "../chat/dms.ts";
import { isHandleAvailable } from "../chat/handles.ts";
import { postMessage } from "../chat/post-message.ts";
import { createThread, markRead, threadMember } from "../chat/threads.ts";
import type { Database } from "../db/database.ts";
import { threadContext } from "../runs/prompt.ts";
import type { RunService } from "../runs/service.ts";
import { threadState } from "../runs/state.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

export function chatRoutes(db: Database, runs: RunService) {
  return new Hono<SessionEnv>()
    .post("/channels/:id/threads", jsonBody(createThreadSchema), (context) => {
      const created = createThread(
        db,
        context.var.userId,
        context.req.param("id"),
        context.req.valid("json"),
      );
      runs.signals.notify(threadContext(db, created.id).workspace.id);
      return context.json(created, 201);
    })
    .get("/threads/:id/messages", (context) =>
      context.json(
        threadState(db, context.var.userId, context.req.param("id")),
      ),
    )
    .post("/threads/:id/messages", jsonBody(postMessageSchema), (context) => {
      const threadId = context.req.param("id");
      const author = threadMember(db, context.var.userId, threadId);
      const posted = postMessage(db, {
        threadId,
        authorMemberId: author.id,
        bodyMd: context.req.valid("json").bodyMd,
      });
      runs.signals.notify(author.workspaceId);
      runs.respond(threadId, {
        messageId: posted.id,
        bodyMd: posted.bodyMd,
        userId: context.var.userId,
      });
      return context.json(posted, 201);
    })
    .post(
      "/tool-calls/:id/decision",
      jsonBody(toolDecisionSchema),
      async (context) => {
        await runs.decide({
          userId: context.var.userId,
          toolCallId: context.req.param("id"),
          decision: context.req.valid("json"),
        });
        return context.json({ ok: true });
      },
    )
    .post("/threads/:id/read", jsonBody(markReadSchema), (context) => {
      markRead(
        db,
        context.var.userId,
        context.req.param("id"),
        context.req.valid("json").messageId,
      );
      return context.json({ ok: true });
    })
    .post("/agents/:id/dm", (context) =>
      context.json(openDm(db, context.var.userId, context.req.param("id"))),
    )
    .get("/dms", (context) =>
      context.json({ dms: listDms(db, context.var.userId) }),
    )
    .get("/handles/:handle", (context) =>
      context.json({
        available: isHandleAvailable(db, context.req.param("handle")),
      }),
    );
}

/** Passing a question: the agent is told (D-046). */
export function questionRoutes(runs: RunService) {
  return new Hono<SessionEnv>().post(
    "/threads/:id/skip-question",
    async (context) => {
      await runs.skip({
        threadId: context.req.param("id"),
        userId: context.var.userId,
      });
      return context.json({ ok: true });
    },
  );
}
