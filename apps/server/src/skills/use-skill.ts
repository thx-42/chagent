import {
  type AgentHeader,
  defaultLocale,
  type Locale,
  type SkillSummary,
} from "@chagent/shared";
import { z } from "zod";
import type { ComputerAccess } from "../computers/access.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { authorize } from "../permissions/authorize.ts";
import { installSkill } from "./install-skill.ts";
import { readSkillFiles } from "./skill-files.ts";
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

/** A tool result, and whether the lookup failed. */
type Answer = { text: string; failed: boolean };

const found = (text: string): Answer => ({ text, failed: false });
const refused = (text: string): Answer => ({ text, failed: true });

/** The workspace's skills, as the tool result the agent reads. */
export async function listSkillsTool(
  where: Where & { agentMemberId: string },
): Promise<Answer> {
  const locale = whereLocale(where);
  if (!mayRead(where) || where.dataDir === undefined) {
    return refused(translate(locale, "skills:model.unavailable"));
  }
  try {
    const skills = await listSkills(where.dataDir, where.workspaceId);
    if (skills.length === 0) {
      return found(translate(locale, "skills:model.empty"));
    }
    const lines = skills
      .map((skill) =>
        translate(locale, "skills:model.catalogItem", {
          name: skill.name,
          description: skill.description,
        }),
      )
      .join("\n");
    return found(lines);
  } catch (error) {
    if (error instanceof AppError) return refused(error.message);
    throw error;
  }
}

type Reader = Where & {
  agentMemberId: string;
  /** Where a skill's files can be copied; absent without a computer. */
  computers?: ComputerAccess | undefined;
  header?: AgentHeader | undefined;
  planning?: boolean | undefined;
};

function installTarget(where: Reader, name: string) {
  const { computers, agentMemberId, header, planning } = where;
  const verdict = authorize({
    actorMemberId: agentMemberId,
    targetMemberId: agentMemberId,
    action: "skill.install",
    powers: computers ? header : undefined,
    planning,
  });
  return verdict === "allow" && computers
    ? { computers, agentId: agentMemberId, name }
    : undefined;
}

/**
 * The body of a skill, as the tool result the agent reads (D-049). Its files
 * are copied into the agent's computer, ready to run (D-083).
 */
export async function useSkill(where: Reader, input: unknown): Promise<Answer> {
  const locale = whereLocale(where);
  const parsed = useSkillInput.safeParse(input);
  if (!parsed.success) {
    return refused(translate(locale, "skills:model.malformedCall"));
  }
  if (!mayRead(where) || where.dataDir === undefined) {
    return refused(translate(locale, "skills:model.unavailable"));
  }
  try {
    const { dataDir, workspaceId } = where;
    const skill = await readSkill(dataDir, workspaceId, parsed.data.name);
    const files = await readSkillFiles(dataDir, workspaceId, skill.name);
    const body = { name: skill.name, body: skill.body };
    const note = await installSkill(
      installTarget(where, skill.name),
      files,
      locale,
    );
    const text = translate(locale, "skills:model.body", body);
    return found([text, note].filter(Boolean).join("\n\n"));
  } catch (error) {
    if (error instanceof AppError) return refused(error.messageIn(locale));
    throw error;
  }
}
