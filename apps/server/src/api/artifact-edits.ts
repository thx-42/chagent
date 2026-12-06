import {
  type ArtifactSummary,
  artifactPathSchema,
  canvasNoteSchema,
  canvasSchema,
} from "@chagent/shared";
import { Hono } from "hono";
import { z } from "zod";
import { reachOf } from "../artifacts/access.ts";
import { getArtifact, readFile } from "../artifacts/artifact-store.ts";
import { applyEdits, editableProperties } from "../artifacts/design-dom.ts";
import { publishVersion } from "../artifacts/publish.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** A value that stays one declaration: no way out of the style attribute. */
const valueSchema = z
  .string()
  .max(100)
  .regex(/^[^;{}<>"\\]*$/);

const editSchema = z.strictObject({
  id: z.number().int().min(0),
  style: z.partialRecord(z.enum(editableProperties), valueSchema).optional(),
  text: z.string().max(2000).optional(),
});

const changeSchema = z.union([
  z.strictObject({
    version: z.number().int().positive(),
    board: artifactPathSchema,
    edits: z.array(editSchema).min(1).max(50),
  }),
  z.strictObject({
    version: z.number().int().positive(),
    notes: z.array(canvasNoteSchema).max(100),
  }),
]);

function designOf(db: Database, id: string, userId: string): ArtifactSummary {
  const found = getArtifact(db, id);
  if (!found || reachOf(db, found, userId) !== "manage") {
    throw new AppError("NOT_FOUND", "artifacts:errors.notFound");
  }
  if (found.kind !== "design") {
    throw new AppError("ARTIFACT_NOT_DESIGN", "artifacts:errors.notDesign");
  }
  return found;
}

function source(db: Database, found: ArtifactSummary, path: string): string {
  const content = readFile(db, found.id, found.version, path);
  if (typeof content !== "string") {
    throw new AppError("NOT_FOUND", "artifacts:errors.notFound");
  }
  return content;
}

/**
 * A human's own changes to a design (D-126): an element's look or text, or
 * the notes on the canvas. Each save is a version, as an agent's would be.
 */
export function artifactEditRoutes(db: Database) {
  return new Hono<SessionEnv>().post(
    "/artifacts/:id/edits",
    jsonBody(changeSchema),
    (context) => {
      const userId = context.var.userId;
      const found = designOf(db, context.req.param("id"), userId);
      const input = context.req.valid("json");
      const author = requireMember(db, userId, found.workspaceId).id;
      const file =
        "board" in input
          ? {
              path: input.board,
              content: applyEdits(source(db, found, input.board), input.edits),
            }
          : {
              path: "canvas.json",
              content: JSON.stringify(
                {
                  ...canvasSchema.parse(
                    JSON.parse(source(db, found, "canvas.json")),
                  ),
                  notes: input.notes,
                },
                null,
                2,
              ),
            };
      const artifact = publishVersion(db, found.id, {
        baseVersion: input.version,
        authorMemberId: author,
        files: [file],
      });
      return context.json({ artifact });
    },
  );
}
