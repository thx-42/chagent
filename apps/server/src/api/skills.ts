import {
  type SaveSkill,
  saveSkillSchema,
  skillDetailSchema,
  skillNameSchema,
  skillSchema,
  skillsSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { readSkillFiles } from "../skills/skill-files.ts";
import {
  deleteSkill,
  listSkills,
  readSkill,
  writeSkill,
} from "../skills/skill-store.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type SkillContext = Context<SessionEnv>;

function requiredParam(context: SkillContext, name: string): string {
  const value = context.req.param(name);
  if (!value) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return value;
}

function memberWorkspace(db: Database, context: SkillContext): string {
  const workspaceId = requiredParam(context, "ws");
  requireMember(db, context.var.userId, workspaceId);
  return workspaceId;
}

function routeName(context: SkillContext): string {
  const name = requiredParam(context, "name");
  if (!skillNameSchema.safeParse(name).success) {
    throw new AppError("INVALID_REQUEST", "api:errors.invalidSkillName", {
      params: { name },
    });
  }
  return name;
}

async function list(db: Database, dataDir: string, context: SkillContext) {
  const workspaceId = memberWorkspace(db, context);
  return context.json(
    skillsSchema.parse({ skills: await listSkills(dataDir, workspaceId) }),
  );
}

async function get(db: Database, dataDir: string, context: SkillContext) {
  const workspaceId = memberWorkspace(db, context);
  const name = routeName(context);
  const skill = await readSkill(dataDir, workspaceId, name);
  const files = await readSkillFiles(dataDir, workspaceId, name);
  return context.json(skillDetailSchema.parse({ ...skill, files }));
}

async function save(
  db: Database,
  dataDir: string,
  context: SkillContext,
  input: SaveSkill,
) {
  const workspaceId = memberWorkspace(db, context);
  const skill = {
    name: routeName(context),
    description: input.description,
    body: input.body,
  };
  await writeSkill(dataDir, workspaceId, skill);
  return context.json(skillSchema.parse(skill));
}

async function remove(db: Database, dataDir: string, context: SkillContext) {
  const workspaceId = memberWorkspace(db, context);
  await deleteSkill(dataDir, workspaceId, routeName(context));
  return context.body(null, 204);
}

export function skillRoutes(db: Database, dataDir: string) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/skills", (context) => list(db, dataDir, context))
    .get("/workspaces/:ws/skills/:name", (context) => get(db, dataDir, context))
    .put("/workspaces/:ws/skills/:name", jsonBody(saveSkillSchema), (context) =>
      save(db, dataDir, context, context.req.valid("json")),
    )
    .delete("/workspaces/:ws/skills/:name", (context) =>
      remove(db, dataDir, context),
    );
}
