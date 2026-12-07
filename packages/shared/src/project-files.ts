import { z } from "zod";

/** A path inside the project, relative to /workspace, never above it. */
export const projectPathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (path) =>
      !path.startsWith("/") &&
      !path.split("/").some((part) => part === ".." || part === ""),
    "a relative path inside the project",
  );

/** The project's files, as the IDE's tree shows them: tracked or not ignored. */
export const projectTreeSchema = z.object({
  files: z.array(projectPathSchema),
  /** More files than the tree shows: the rest is reached by search. */
  truncated: z.boolean(),
});

/** A file as the editor opens it; `version` is its content's hash, for safe saves. */
export const projectFileSchema = z.object({
  path: projectPathSchema,
  content: z.string(),
  version: z.string(),
  truncated: z.boolean(),
});

/**
 * A save: the content the person wrote from `baseVersion`. If the file moved on
 * meanwhile (an agent wrote to it), the server merges both (D-140).
 */
export const saveProjectFileSchema = z.strictObject({
  content: z.string().max(1_000_000),
  baseVersion: z.string().max(128),
});

/** What a save gives back: the file now, and whether it was merged or holds a conflict. */
export const savedProjectFileSchema = z.object({
  file: projectFileSchema,
  outcome: z.enum(["saved", "merged", "conflict"]),
});

/** One line of a search result; columns and lines count from 1. */
export const projectSearchMatchSchema = z.object({
  path: projectPathSchema,
  line: z.number().int().min(1),
  column: z.number().int().min(1),
  text: z.string().max(300),
});

/** What a search in the project's files gives back. */
export const projectSearchSchema = z.object({
  matches: z.array(projectSearchMatchSchema),
  /** More matches than the list holds: narrow the pattern. */
  truncated: z.boolean(),
});

export type ProjectSearchMatch = z.infer<typeof projectSearchMatchSchema>;
export type ProjectSearch = z.infer<typeof projectSearchSchema>;
export type ProjectTree = z.infer<typeof projectTreeSchema>;
export type ProjectFile = z.infer<typeof projectFileSchema>;
export type SaveProjectFile = z.infer<typeof saveProjectFileSchema>;
export type SavedProjectFile = z.infer<typeof savedProjectFileSchema>;
