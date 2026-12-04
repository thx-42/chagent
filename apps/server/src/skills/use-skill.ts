import type { SkillSummary } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { authorize } from "../permissions/authorize.ts";
import { listSkills, readSkill } from "./skill-store.ts";

export const useSkillInput = z.object({
  name: z.string().min(1).max(64).describe("Le nom de la skill, tel que listé"),
});

type Where = { dataDir?: string | undefined; workspaceId: string };

/** The workspace's skills, or none when the server keeps no files (tests). */
export function workspaceSkills(where: Where): Promise<SkillSummary[]> {
  return where.dataDir === undefined
    ? Promise.resolve([])
    : listSkills(where.dataDir, where.workspaceId);
}

/** What the agent reads in its instructions: names and descriptions only. */
export function skillCatalog(skills: SkillSummary[]): string {
  if (skills.length === 0) return "";
  return [
    "Skills du workspace : avant une tâche qui correspond à l’une d’elles, charge-la avec `use_skill` et suis-la.",
    ...skills.map((skill) => `- ${skill.name} : ${skill.description}`),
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

const unavailable = "Les skills ne sont pas disponibles ici.";

export const listSkillsInput = z.object({});

/** The workspace's skills, as the tool result the agent reads. */
export async function listSkillsTool(
  where: Where & { agentMemberId: string },
): Promise<string> {
  if (!mayRead(where) || where.dataDir === undefined) return unavailable;
  try {
    const skills = await listSkills(where.dataDir, where.workspaceId);
    if (skills.length === 0) return "Le workspace n’a aucune skill.";
    return skills.map((s) => `- ${s.name} : ${s.description}`).join("\n");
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
  const parsed = useSkillInput.safeParse(input);
  if (!parsed.success) return "Appel mal formé : donne le `name` d’une skill.";
  if (!mayRead(where) || where.dataDir === undefined) return unavailable;
  try {
    const skill = await readSkill(
      where.dataDir,
      where.workspaceId,
      parsed.data.name,
    );
    return `Skill « ${skill.name} » :\n\n${skill.body}`;
  } catch (error) {
    if (error instanceof AppError) return error.message;
    throw error;
  }
}
