import {
  gitBranchesSchema,
  gitCheckoutSchema,
  gitCommitBodySchema,
  gitDiffLinesSchema,
  gitDiffSchema,
  gitLogSchema,
  gitPathsSchema,
  gitStatusSchema,
  projectPathSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { gitDiffLines } from "../projects/project-git-diff.ts";
import { gitBranches, gitLog } from "../projects/project-git-log.ts";
import { gitDiff, gitStatus } from "../projects/project-git-status.ts";
import {
  gitCheckout,
  gitCommit,
  gitStage,
  gitUnstage,
} from "../projects/project-git-write.ts";
import { projectLink, requireRunning } from "./project-files-routes.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

const git = "/workspaces/:workspaceId/projects/:projectId/git";

type Links = Pick<MachineLinks, "of">;
type ProjectIdOf = (context: Context<SessionEnv>) => string;

function pathOf(context: Context<SessionEnv>): string {
  const parsed = projectPathSchema.safeParse(context.req.query("path"));
  if (!parsed.success) {
    throw new AppError("INVALID_REQUEST", "projects:errors.invalidPath");
  }
  return parsed.data;
}

/** The IDE's Git panel: status, diff, stage, commit, history and branches (no network). */
export function projectGitRoutes(
  db: Database,
  links: Links | undefined,
  projectIdOf: ProjectIdOf,
) {
  /** The running project's id and the link of its machine. */
  function target(context: Context<SessionEnv>) {
    const projectId = projectIdOf(context);
    requireRunning(db, projectId);
    return { projectId, link: projectLink(db, links, projectId) };
  }

  return new Hono<SessionEnv>()
    .get(`${git}/status`, async (context) => {
      const { link, projectId } = target(context);
      return context.json(
        gitStatusSchema.parse(await gitStatus(link, projectId)),
      );
    })
    .get(`${git}/diff`, async (context) => {
      const path = pathOf(context);
      const { link, projectId } = target(context);
      const staged = context.req.query("staged") === "1";
      const diff = await gitDiff(link, projectId, path, staged);
      return context.json(gitDiffSchema.parse(diff));
    })
    .get(`${git}/diff/lines`, async (context) => {
      const path = pathOf(context);
      const { link, projectId } = target(context);
      const start = Number(context.req.query("start") ?? "0");
      if (!Number.isSafeInteger(start) || start < 0) {
        throw new AppError("INVALID_REQUEST", "projects:errors.diffStart");
      }
      const staged = context.req.query("staged") === "1";
      const lines = await gitDiffLines(link, projectId, {
        path,
        staged,
        start,
      });
      return context.json(gitDiffLinesSchema.parse(lines));
    })
    .post(`${git}/stage`, jsonBody(gitPathsSchema), async (context) => {
      const { link, projectId } = target(context);
      await gitStage(link, projectId, context.req.valid("json").paths);
      return context.json({ ok: true });
    })
    .post(`${git}/unstage`, jsonBody(gitPathsSchema), async (context) => {
      const { link, projectId } = target(context);
      await gitUnstage(link, projectId, context.req.valid("json").paths);
      return context.json({ ok: true });
    })
    .post(`${git}/commit`, jsonBody(gitCommitBodySchema), async (context) => {
      const { link, projectId } = target(context);
      const { message } = context.req.valid("json");
      return context.json(await gitCommit(link, projectId, message));
    })
    .get(`${git}/log`, async (context) => {
      const { link, projectId } = target(context);
      const limit = Number(context.req.query("limit") ?? Number.NaN);
      const log = Number.isFinite(limit)
        ? await gitLog(link, projectId, limit)
        : await gitLog(link, projectId);
      return context.json(gitLogSchema.parse(log));
    })
    .get(`${git}/branches`, async (context) => {
      const { link, projectId } = target(context);
      const branches = await gitBranches(link, projectId);
      return context.json(gitBranchesSchema.parse(branches));
    })
    .post(`${git}/checkout`, jsonBody(gitCheckoutSchema), async (context) => {
      const { link, projectId } = target(context);
      await gitCheckout(link, projectId, context.req.valid("json"));
      return context.json({ ok: true });
    });
}
