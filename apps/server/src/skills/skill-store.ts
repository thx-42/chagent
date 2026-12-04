import { randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  type Skill,
  type SkillSummary,
  skillNameSchema,
} from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { parseSkillFile, serializeSkillFile } from "./skill-file.ts";

const workspaceIdSchema = z.uuid();

function skillsDirectory(dataDir: string, workspaceId: string): string {
  if (!workspaceIdSchema.safeParse(workspaceId).success) {
    throw new AppError(
      "SKILL_PATH_INVALID",
      `L'identifiant de workspace « ${workspaceId} » n'est pas un UUID valide. Utilisez l'identifiant fourni par chagent.`,
    );
  }
  return join(dataDir, "workspaces", workspaceId, "skills");
}

function checkName(name: string): void {
  if (!skillNameSchema.safeParse(name).success) {
    throw new AppError(
      "SKILL_PATH_INVALID",
      `Le nom de skill « ${name} » est invalide. Utilisez 2 à 64 caractères : une lettre minuscule, puis des lettres minuscules, chiffres ou tirets.`,
    );
  }
}

export function skillFilePath(
  dataDir: string,
  workspaceId: string,
  name: string,
): string {
  const directory = skillsDirectory(dataDir, workspaceId);
  checkName(name);
  return join(directory, name, "SKILL.md");
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

async function readFileContent(
  filePath: string,
  name: string,
): Promise<string> {
  try {
    return await readFile(filePath, "utf8");
  } catch (cause) {
    if (isNotFound(cause)) {
      throw new AppError(
        "SKILL_NOT_FOUND",
        `La skill « ${name} » est introuvable. Vérifiez son nom ou créez-la.`,
        { cause },
      );
    }
    throw new AppError(
      "SKILL_FILE_IO",
      `Impossible de lire le fichier de skill « ${filePath} ». Vérifiez qu'il existe et que chagent a les droits de lecture.`,
      { cause },
    );
  }
}

function parseNamed(content: string, filePath: string, name: string): Skill {
  let skill: Skill;
  try {
    skill = parseSkillFile(content);
  } catch (cause) {
    if (cause instanceof AppError && cause.code === "SKILL_FILE_INVALID") {
      throw new AppError(
        "SKILL_FILE_INVALID",
        `Fichier de skill invalide « ${filePath} » : ${cause.message}`,
        { cause },
      );
    }
    throw cause;
  }
  if (skill.name !== name) {
    throw new AppError(
      "SKILL_FILE_INVALID",
      `Fichier de skill invalide « ${filePath} » : le champ name « ${skill.name} » ne correspond pas au dossier « ${name} ». Alignez-les.`,
    );
  }
  return skill;
}

async function loadSkill(filePath: string, name: string): Promise<Skill> {
  return parseNamed(await readFileContent(filePath, name), filePath, name);
}

async function listDirectories(directory: string): Promise<Dirent[]> {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (cause) {
    if (isNotFound(cause)) return [];
    throw new AppError(
      "SKILL_FILE_IO",
      `Impossible de lister les skills du dossier « ${directory} ». Vérifiez les droits de lecture.`,
      { cause },
    );
  }
}

export async function listSkills(
  dataDir: string,
  workspaceId: string,
): Promise<SkillSummary[]> {
  const directory = skillsDirectory(dataDir, workspaceId);
  const entries = await listDirectories(directory);
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const skills: SkillSummary[] = [];
  for (const name of names) {
    try {
      const skill = await loadSkill(join(directory, name, "SKILL.md"), name);
      skills.push({ name: skill.name, description: skill.description });
    } catch (cause) {
      if (cause instanceof AppError && cause.code === "SKILL_NOT_FOUND")
        continue;
      throw cause;
    }
  }
  return skills;
}

export async function readSkill(
  dataDir: string,
  workspaceId: string,
  name: string,
): Promise<Skill> {
  return loadSkill(skillFilePath(dataDir, workspaceId, name), name);
}

// Never hides the write error: a failed cleanup is attached to it.
async function discardTempFile(
  filePath: string,
  writeError: unknown,
): Promise<unknown> {
  try {
    await rm(filePath, { force: true });
    return writeError;
  } catch (cleanupError) {
    return new AggregateError([writeError, cleanupError]);
  }
}

export async function writeSkill(
  dataDir: string,
  workspaceId: string,
  skill: Skill,
): Promise<void> {
  const filePath = skillFilePath(dataDir, workspaceId, skill.name);
  const content = serializeSkillFile(skill);
  const directory = dirname(filePath);
  const tempPath = join(
    directory,
    `.${basename(filePath)}.${process.pid}.${randomUUID()}.tmp`,
  );
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(tempPath, content, "utf8");
    await rename(tempPath, filePath);
  } catch (error) {
    const cause = await discardTempFile(tempPath, error);
    throw new AppError(
      "SKILL_FILE_IO",
      `Impossible d'écrire le fichier de skill « ${filePath} ». Vérifiez les droits d'écriture du dossier et l'espace disque disponible.`,
      { cause },
    );
  }
}

export async function deleteSkill(
  dataDir: string,
  workspaceId: string,
  name: string,
): Promise<void> {
  const directory = dirname(skillFilePath(dataDir, workspaceId, name));
  try {
    await rm(directory, { recursive: true });
  } catch (cause) {
    if (isNotFound(cause)) {
      throw new AppError(
        "SKILL_NOT_FOUND",
        `La skill « ${name} » est introuvable. Vérifiez son nom ou créez-la.`,
        { cause },
      );
    }
    throw new AppError(
      "SKILL_FILE_IO",
      `Impossible de supprimer la skill « ${name} ». Vérifiez les droits d'écriture du dossier.`,
      { cause },
    );
  }
}
