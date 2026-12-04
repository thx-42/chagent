import {
  type SaveSkill,
  saveSkillSchema,
  skillNameSchema,
  skillSchema,
  skillsSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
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
  if (!value) throw new AppError("NOT_FOUND", "Ressource introuvable.");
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
    throw new AppError(
      "INVALID_REQUEST",
      `Le nom de skill « ${name} » est invalide. Utilisez 2 à 64 caractères : une lettre minuscule, puis des lettres minuscules, chiffres ou tirets.`,
    );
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
  const skill = await readSkill(dataDir, workspaceId, routeName(context));
  return context.json(skillSchema.parse(skill));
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
