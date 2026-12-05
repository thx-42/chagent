import { randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import {
  access,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { type Skill, type SkillFile, skillFileSchema } from "@chagent/shared";
import { AppError } from "../errors.ts";
import { serializeSkillFile } from "./skill-file.ts";
import { skillFilePath } from "./skill-store.ts";

function ioError(directory: string, cause: unknown): AppError {
  return new AppError("SKILL_FILE_IO", "skills:errors.writeFailed", {
    cause,
    params: { filePath: directory },
  });
}

export async function skillExists(
  dataDir: string,
  workspaceId: string,
  name: string,
): Promise<boolean> {
  const path = skillFilePath(dataDir, workspaceId, name);
  try {
    await access(path);
    return true;
  } catch (cause) {
    if (cause instanceof Error && "code" in cause && cause.code === "ENOENT") {
      return false;
    }
    throw ioError(path, cause);
  }
}

/** The files beside SKILL.md, sorted; links are not followed. */
export async function readSkillFiles(
  dataDir: string,
  workspaceId: string,
  name: string,
): Promise<SkillFile[]> {
  const directory = dirname(skillFilePath(dataDir, workspaceId, name));
  let entries: Dirent[];
  try {
    entries = await readdir(directory, {
      recursive: true,
      withFileTypes: true,
    });
  } catch (cause) {
    throw new AppError("SKILL_FILE_IO", "skills:errors.readFailed", {
      cause,
      params: { filePath: directory },
    });
  }
  const files: SkillFile[] = [];
  for (const entry of entries.filter((one) => one.isFile())) {
    const full = join(entry.parentPath, entry.name);
    const path = relative(directory, full).split(sep).join("/");
    // SKILL.md and anything put there by hand under a name we do not serve.
    if (!skillFileSchema.shape.path.safeParse(path).success) continue;
    const content = await readFile(full, "utf8");
    const parsed = skillFileSchema.safeParse({ path, content });
    if (!parsed.success) {
      throw new AppError("SKILL_FILE_INVALID", "skills:errors.fileTooLarge", {
        cause: parsed.error,
        params: { path: full },
      });
    }
    files.push(parsed.data);
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function fill(directory: string, skill: Skill, files: SkillFile[]) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "SKILL.md"), serializeSkillFile(skill));
  for (const file of files) {
    const target = join(directory, file.path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.content);
  }
}

/**
 * Puts a whole skill folder in place at once: no reader ever sees half of it,
 * and a failure leaves the previous version.
 */
export async function publishSkillFolder(
  dataDir: string,
  workspaceId: string,
  skill: Skill,
  files: SkillFile[],
): Promise<void> {
  const target = dirname(skillFilePath(dataDir, workspaceId, skill.name));
  const id = randomUUID();
  const staged = join(dirname(target), `.new-${id}`);
  const previous = join(dirname(target), `.old-${id}`);
  const replacing = await skillExists(dataDir, workspaceId, skill.name);
  try {
    await fill(staged, skill, files);
    if (replacing) await rename(target, previous);
    try {
      await rename(staged, target);
    } catch (error) {
      if (replacing) await rename(previous, target);
      throw error;
    }
  } catch (cause) {
    throw ioError(target, cause);
  } finally {
    await rm(staged, { recursive: true, force: true });
  }
  await rm(previous, { recursive: true, force: true });
}
