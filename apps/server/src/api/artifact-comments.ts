import { artifactPathSchema } from "@chagent/shared";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { reachOf } from "../artifacts/access.ts";
import { getArtifact } from "../artifacts/artifact-store.ts";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { artifactComment } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import type { RunService } from "../runs/service.ts";
import { postHumanMessage } from "./chat.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const commentSchema = z.strictObject({
  board: artifactPathSchema,
  boardTitle: z.string().min(1).max(120),
  x: z.number().int().min(0).max(8000),
  y: z.number().int().min(0).max(8000),
  text: z.string().trim().min(1).max(2000),
});

function managed(db: Database, id: string, userId: string) {
  const found = getArtifact(db, id);
  if (!found || reachOf(db, found, userId) !== "manage") {
    throw new AppError("NOT_FOUND", "artifacts:errors.notFound");
  }
  return found;
}

/**
 * Pins on a design's boards (D-120): each is kept, and said in the
 * conversation the design was born in, which wakes its agent.
 */
export function artifactCommentRoutes(db: Database, runs: RunService) {
  return new Hono<SessionEnv>()
    .get("/artifacts/:id/comments", (context) => {
      const found = managed(db, context.req.param("id"), context.var.userId);
      const comments = db
        .select()
        .from(artifactComment)
        .where(eq(artifactComment.artifactId, found.id))
        .orderBy(asc(artifactComment.createdAt))
        .all()
        .map((row) => ({
          ...row,
          createdAt: row.createdAt.getTime(),
          settled: found.version > row.version,
        }));
      return context.json({ comments });
    })
    .post("/artifacts/:id/comments", jsonBody(commentSchema), (context) => {
      const userId = context.var.userId;
      const found = managed(db, context.req.param("id"), userId);
      const input = context.req.valid("json");
      if (found.threadId === null) {
        throw new AppError("NOT_FOUND", "artifacts:errors.noConversation");
      }
      const id = newId();
      db.insert(artifactComment)
        .values({
          id,
          artifactId: found.id,
          version: found.version,
          board: input.board,
          x: input.x,
          y: input.y,
          text: input.text,
          authorUserId: userId,
          createdAt: new Date(),
        })
        .run();
      const bodyMd = translate(
        workspaceLocale(db, found.workspaceId),
        "artifacts:chat.comment",
        {
          ...input,
          board: input.boardTitle,
          title: found.title,
          slug: found.slug,
          version: found.version,
        },
      );
      postHumanMessage(db, runs, {
        userId,
        threadId: found.threadId,
        bodyMd,
        ...(found.authorMemberId && {
          mentions: { members: [found.authorMemberId], files: [], skills: [] },
        }),
      });
      return context.json({ id }, 201);
    });
}
