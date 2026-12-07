import { z } from "zod";
import { projectPathSchema } from "./project-files.ts";

/** What happened to a file on one side (index or working copy), as Git says it. */
export const gitChangeSchema = z.enum([
  "unmodified",
  "modified",
  "added",
  "deleted",
  "renamed",
  "copied",
  "untracked",
  "ignored",
  "conflicted",
]);

/** One changed file; `origPath` is where a renamed or copied file came from. */
export const gitFileStatusSchema = z.object({
  path: projectPathSchema,
  origPath: projectPathSchema.optional(),
  index: gitChangeSchema,
  worktree: gitChangeSchema,
});

/** The repository's state: branch (null when HEAD is detached), upstream and changes. */
export const gitStatusSchema = z.object({
  branch: z.string().nullable(),
  upstream: z.string().nullable(),
  ahead: z.number().int().min(0),
  behind: z.number().int().min(0),
  files: z.array(gitFileStatusSchema),
});

/** Both versions of a file, whole, for a side-by-side diff. */
export const gitDiffSchema = z.object({
  path: projectPathSchema,
  /** HEAD's version, or the index's when the diff is not staged. */
  original: z.string(),
  /** The index's version when staged, the working copy's otherwise. */
  modified: z.string(),
  truncated: z.boolean(),
});

/** One entry of the history. */
export const gitCommitSchema = z.object({
  hash: z.string(),
  parents: z.array(z.string()),
  author: z.string(),
  email: z.string(),
  date: z.iso.datetime({ offset: true }),
  subject: z.string(),
  refs: z.array(z.string()),
});

/** The history of every branch, newest first, children before parents. */
export const gitLogSchema = z.object({
  commits: z.array(gitCommitSchema),
  truncated: z.boolean(),
});

/** Local and remote branches; `current` is null when HEAD is detached. */
export const gitBranchesSchema = z.object({
  current: z.string().nullable(),
  branches: z.array(
    z.object({
      name: z.string(),
      remote: z.boolean(),
      upstream: z.string().nullable(),
      lastCommitDate: z.string(),
    }),
  ),
});

/** Files to stage or unstage. */
export const gitPathsSchema = z.strictObject({
  paths: z.array(projectPathSchema).min(1).max(500),
});

/** A commit of what is staged. */
export const gitCommitBodySchema = z.strictObject({
  message: z.string().trim().min(1).max(10_000),
});

/**
 * A branch name, close to `git check-ref-format --branch`: no space, control
 * character, `..`, `@{`, `//` or `~^:?*[\`; not starting with `-` or `/`, not
 * ending with `/`, `.` or `.lock`.
 */
export const gitBranchNameSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses
    /^(?![-/])(?!.*\.\.)(?!.*@\{)(?!.*\/\/)(?!.*\/\.)(?!.*(?:\/|\.|\.lock)$)[^\s\x00-\x1f\x7f~^:?*[\\]+$/,
  );

/** Switches to a branch, created from HEAD when `create` is set. */
export const gitCheckoutSchema = z.strictObject({
  branch: gitBranchNameSchema,
  create: z.boolean().default(false),
});

export type GitChange = z.infer<typeof gitChangeSchema>;
export type GitFileStatus = z.infer<typeof gitFileStatusSchema>;
export type GitStatus = z.infer<typeof gitStatusSchema>;
export type GitDiff = z.infer<typeof gitDiffSchema>;
export type GitCommit = z.infer<typeof gitCommitSchema>;
export type GitLog = z.infer<typeof gitLogSchema>;
export type GitBranches = z.infer<typeof gitBranchesSchema>;
export type GitPaths = z.infer<typeof gitPathsSchema>;
export type GitCommitBody = z.infer<typeof gitCommitBodySchema>;
export type GitCheckout = z.infer<typeof gitCheckoutSchema>;
