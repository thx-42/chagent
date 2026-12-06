import { z } from "zod";

export const artifactKinds = ["app", "design"] as const;
export const artifactKindSchema = z.enum(artifactKinds);
export type ArtifactKind = z.infer<typeof artifactKindSchema>;

export const artifactVisibilities = ["private", "workspace", "public"] as const;
export const artifactVisibilitySchema = z.enum(artifactVisibilities);
export type ArtifactVisibility = z.infer<typeof artifactVisibilitySchema>;

/** Limits of one version (D-119). */
export const artifactLimits = {
  files: 100,
  bytes: 2_000_000,
  titleLength: 120,
} as const;

/** The text files an artifact may hold, by extension. */
export const artifactTypes: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  svg: "image/svg+xml; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};

const segment = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}$/;

/** A file path inside an artifact: `index.html`, `js/app.js`; no traversal. */
export const artifactPathSchema = z
  .string()
  .min(1)
  .max(300)
  .refine(
    (path) => path.split("/").every((part) => segment.test(part)),
    "each part of a path has letters, digits, _ . - and starts with a letter, digit or _",
  )
  .refine((path) => path.split("/").length <= 6, "at most 6 folders deep")
  .refine(
    (path) => Object.hasOwn(artifactTypes, path.split(".").pop() ?? ""),
    `the extension is one of ${Object.keys(artifactTypes).join(", ")}`,
  );

export const artifactFileSchema = z.object({
  path: artifactPathSchema,
  content: z.string(),
});
export type ArtifactFile = z.infer<typeof artifactFileSchema>;

export const canvasNoteSchema = z.object({
  id: z.string().min(1).max(40),
  x: z.number(),
  y: z.number(),
  text: z.string().max(1000),
});
export type CanvasNote = z.infer<typeof canvasNoteSchema>;

/** A design's index: where each board sits on the canvas (D-123). */
export const canvasSchema = z.object({
  boards: z
    .array(
      z.object({
        file: artifactPathSchema,
        title: z.string().min(1).max(120),
        x: z.number(),
        y: z.number(),
        w: z.number().min(40).max(8000),
        h: z.number().min(40).max(8000),
      }),
    )
    .min(1)
    .max(60),
  /** Notes humans pin on the canvas, beside the boards (D-126). */
  notes: z.array(canvasNoteSchema).max(100).optional(),
});
export type Canvas = z.infer<typeof canvasSchema>;

/**
 * What the conversation shows of a call that published an artifact: the
 * call's display text, as JSON (D-121).
 */
export const artifactShownSchema = z.object({
  artifactId: z.string(),
  slug: z.string(),
  title: z.string(),
  kind: artifactKindSchema,
  version: z.number().int().positive(),
});
export type ArtifactShown = z.infer<typeof artifactShownSchema>;

/** Creation mode, as the conversation shows it: what is about to be made (D-125). */
export const artifactBegunSchema = z.object({
  title: z.string(),
  kind: artifactKindSchema,
  plan: z.string(),
});
export type ArtifactBegun = z.infer<typeof artifactBegunSchema>;

/** The tools that publish an artifact version. */
export const artifactPublishTools = ["create_artifact", "edit_artifact"];

/** An artifact as lists and panels show it. */
export const artifactSummarySchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  slug: z.string(),
  kind: artifactKindSchema,
  title: z.string(),
  visibility: artifactVisibilitySchema,
  version: z.number().int().positive(),
  authorMemberId: z.string().nullable(),
  threadId: z.string().nullable(),
  ownerUserId: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type ArtifactSummary = z.infer<typeof artifactSummarySchema>;
