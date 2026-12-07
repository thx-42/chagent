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

/** At most this many diff lines come back at once; the IDE keeps at most three pages. */
export const GIT_DIFF_PAGE_LINES = 1000;

/** One line of a unified diff, numbered on each side it belongs to. */
export const gitDiffLineSchema = z.object({
  kind: z.enum(["hunk", "context", "add", "del"]),
  oldLine: z.number().int().min(0).nullable(),
  newLine: z.number().int().min(0).nullable(),
  text: z.string(),
});

/**
 * A window of a file's diff, so a huge diff never reaches the browser whole:
 * `lines` start at line `start` of the `total` lines of the diff.
 */
export const gitDiffLinesSchema = z.object({
  path: projectPathSchema,
  start: z.number().int().min(0),
  total: z.number().int().min(0),
  binary: z.boolean(),
  lines: z.array(gitDiffLineSchema),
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
export type GitCommit = z.infer<typeof gitCommitSchema>;
export type GitLog = z.infer<typeof gitLogSchema>;
export type GitBranches = z.infer<typeof gitBranchesSchema>;
export type GitPaths = z.infer<typeof gitPathsSchema>;
export type GitCommitBody = z.infer<typeof gitCommitBodySchema>;
export type GitCheckout = z.infer<typeof gitCheckoutSchema>;
export type GitDiffLine = z.infer<typeof gitDiffLineSchema>;
export type GitDiffLines = z.infer<typeof gitDiffLinesSchema>;

/** A Git credential a project's container asks for, waiting for a human (D-154). */
export const gitAccessAskSchema = z.strictObject({
  askId: z.string(),
  host: z.string(),
  path: z.string().nullable(),
  command: z.string(),
  askedAt: z.iso.datetime(),
  /** The name of the project's vault key, never its value; null without one. */
  keyName: z.string().nullable(),
});

export const gitAccessListSchema = z.strictObject({
  asks: z.array(gitAccessAskSchema),
});

/** Allow once or refuse. */
export const gitAccessDecisionSchema = z.strictObject({ allow: z.boolean() });

export type GitAccessAskView = z.infer<typeof gitAccessAskSchema>;
export type GitAccessList = z.infer<typeof gitAccessListSchema>;
export type GitAccessDecision = z.infer<typeof gitAccessDecisionSchema>;
