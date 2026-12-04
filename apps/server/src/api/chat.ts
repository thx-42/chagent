import {
  createThreadSchema,
  type Message,
  markReadSchema,
  type PostMessage,
  postMessageSchema,
  toolDecisionSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import { listDms, openDm } from "../chat/dms.ts";
import { isHandleAvailable } from "../chat/handles.ts";
import { mentionedAgents } from "../chat/mentions.ts";
import { postMessage } from "../chat/post-message.ts";
import { createThread, markRead, threadMember } from "../chat/threads.ts";
import { checkUploads } from "../chat/uploads.ts";
import type { Database } from "../db/database.ts";
import { threadContext } from "../runs/prompt.ts";
import type { RunService } from "../runs/service.ts";
import { threadState } from "../runs/state.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** A human writes: the agents it names answer, or the principal (D-048). */
function postHumanMessage(
  db: Database,
  runs: RunService,
  input: PostMessage & { userId: string; threadId: string },
): Message {
  const { userId, threadId, bodyMd, mentions } = input;
  const author = threadMember(db, userId, threadId);
  const agents = mentions
    ? mentionedAgents(db, author.workspaceId, mentions)
    : [];
  if (mentions) checkUploads(db, author.workspaceId, mentions.files);
  const posted = postMessage(db, {
    threadId,
    authorMemberId: author.id,
    bodyMd,
    ...(mentions && { mentions }),
  });
  runs.signals.notify(author.workspaceId);
  runs.respond(threadId, { messageId: posted.id, bodyMd, userId }, agents);
  return posted;
}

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
      const posted = postHumanMessage(db, runs, {
        userId: context.var.userId,
        threadId: context.req.param("id"),
        ...context.req.valid("json"),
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
