import {
  createThreadSchema,
  markReadSchema,
  postMessageSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import { listDms, openDm } from "../chat/dms.ts";
import { isHandleAvailable } from "../chat/handles.ts";
import { postMessage } from "../chat/post-message.ts";
import {
  createThread,
  listMessages,
  markRead,
  threadMember,
} from "../chat/threads.ts";
import type { Database } from "../db/database.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

export function chatRoutes(db: Database) {
  return new Hono<SessionEnv>()
    .post("/channels/:id/threads", jsonBody(createThreadSchema), (context) =>
      context.json(
        createThread(
          db,
          context.var.userId,
          context.req.param("id"),
          context.req.valid("json"),
        ),
        201,
      ),
    )
    .get("/threads/:id/messages", (context) =>
      context.json({
        messages: listMessages(db, context.var.userId, context.req.param("id")),
      }),
    )
    .post("/threads/:id/messages", jsonBody(postMessageSchema), (context) => {
      const threadId = context.req.param("id");
      const author = threadMember(db, context.var.userId, threadId);
      return context.json(
        postMessage(db, {
          threadId,
          authorMemberId: author.id,
          bodyMd: context.req.valid("json").bodyMd,
        }),
        201,
      );
    })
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
