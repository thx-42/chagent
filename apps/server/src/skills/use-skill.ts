import { defaultLocale, type Locale, type SkillSummary } from "@chagent/shared";
import { z } from "zod";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { authorize } from "../permissions/authorize.ts";
import { listSkills, readSkill } from "./skill-store.ts";

export function useSkillInputFor(locale: Locale) {
  return z.object({
    name: z
      .string()
      .min(1)
      .max(64)
      .describe(translate(locale, "skills:model.nameDescription")),
  });
}

export const useSkillInput = useSkillInputFor(defaultLocale);

type Where = {
  dataDir?: string | undefined;
  workspaceId: string;
  db: Pick<Database, "select">;
};

function whereLocale(where: Where): Locale {
  return workspaceLocale(where.db, where.workspaceId);
}

/** The workspace's skills, or none when the server keeps no files (tests). */
export function workspaceSkills(where: Where): Promise<SkillSummary[]> {
  return where.dataDir === undefined
    ? Promise.resolve([])
    : listSkills(where.dataDir, where.workspaceId);
}

/** What the agent reads in its instructions: names and descriptions only. */
export function skillCatalog(skills: SkillSummary[], locale: Locale): string {
  if (skills.length === 0) return "";
  return [
    translate(locale, "skills:model.catalogIntro"),
    ...skills.map((skill) =>
      translate(locale, "skills:model.catalogItem", {
        name: skill.name,
        description: skill.description,
      }),
    ),
  ].join("\n");
}

function mayRead(where: { agentMemberId: string }): boolean {
  const verdict = authorize({
    actorMemberId: where.agentMemberId,
    targetMemberId: where.agentMemberId,
    action: "skill.read",
  });
  return verdict === "allow";
}

export const listSkillsInput = z.object({});

/** The workspace's skills, as the tool result the agent reads. */
export async function listSkillsTool(
  where: Where & { agentMemberId: string },
): Promise<string> {
  const locale = whereLocale(where);
  if (!mayRead(where) || where.dataDir === undefined) {
    return translate(locale, "skills:model.unavailable");
  }
  try {
    const skills = await listSkills(where.dataDir, where.workspaceId);
    if (skills.length === 0) return translate(locale, "skills:model.empty");
    return skills
      .map((skill) =>
        translate(locale, "skills:model.catalogItem", {
          name: skill.name,
          description: skill.description,
        }),
      )
      .join("\n");
  } catch (error) {
    if (error instanceof AppError) return error.message;
    throw error;
  }
}

/** The body of a skill, as the tool result the agent reads (D-049). */
export async function useSkill(
  where: Where & { agentMemberId: string },
  input: unknown,
): Promise<string> {
  const locale = whereLocale(where);
  const parsed = useSkillInput.safeParse(input);
  if (!parsed.success) return translate(locale, "skills:model.malformedCall");
  if (!mayRead(where) || where.dataDir === undefined) {
    return translate(locale, "skills:model.unavailable");
  }
  try {
    const skill = await readSkill(
      where.dataDir,
      where.workspaceId,
      parsed.data.name,
    );
    return translate(locale, "skills:model.body", {
      name: skill.name,
      body: skill.body,
    });
  } catch (error) {
    if (error instanceof AppError) return error.message;
    throw error;
  }
}
