import { z } from "zod";

export const projectSessionStateSchema = z.enum(["active", "merged", "closed"]);

/** A session of a project: a thread, an agent, a branch and a place (D-172). */
export const projectSessionSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  threadId: z.string(),
  agentMemberId: z.string(),
  /** The thread's title. */
  title: z.string(),
  /** Null means it works on the current branch, without a worktree. */
  branch: z.string().nullable(),
  baseBranch: z.string(),
  /** Its working directory in the container. */
  path: z.string(),
  state: projectSessionStateSchema,
  createdAt: z.iso.datetime(),
});

/** Creating a session: the agent, where it works, its first words. */
export const createProjectSessionSchema = z.strictObject({
  agentMemberId: z.string().min(1),
  ownBranch: z.boolean().default(true),
  title: z.string().trim().min(1).max(120),
});

/** Ending a session, merged or not: its branch goes too unless kept. */
export const endProjectSessionSchema = z.strictObject({
  dropBranch: z.boolean().default(true),
});

/** What merging a session would bring, read without touching the repository. */
export const projectSessionReviewSchema = z.object({
  files: z.array(
    z.object({ path: z.string(), added: z.number(), removed: z.number() }),
  ),
  commits: z.number(),
  /** Files that would conflict with the base branch; empty when it merges cleanly. */
  conflicts: z.array(z.string()),
});

export type ProjectSessionReview = z.infer<typeof projectSessionReviewSchema>;
export type ProjectSessionState = z.infer<typeof projectSessionStateSchema>;
export type ProjectSession = z.infer<typeof projectSessionSchema>;
export type CreateProjectSession = z.infer<typeof createProjectSessionSchema>;
