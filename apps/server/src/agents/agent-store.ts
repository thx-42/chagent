import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { type AgentFile, handleSchema } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { parseAgentFile, serializeAgentFile } from "./agent-file.ts";

const workspaceIdSchema = z.uuid();

export function agentFilePath(
  dataDir: string,
  workspaceId: string,
  handle: string,
): string {
  if (!workspaceIdSchema.safeParse(workspaceId).success) {
    throw new AppError(
      "AGENT_PATH_INVALID",
      `L'identifiant de workspace « ${workspaceId} » n'est pas un UUID valide. Utilisez l'identifiant fourni par chagent.`,
    );
  }
  if (!handleSchema.safeParse(handle).success) {
    throw new AppError(
      "AGENT_PATH_INVALID",
      `Le handle d'agent « ${handle} » est invalide. Utilisez 2 à 32 caractères : une lettre minuscule, puis des lettres minuscules, chiffres ou tirets bas.`,
    );
  }
  return join(dataDir, "workspaces", workspaceId, "agents", `${handle}.md`);
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export async function readAgentFile(filePath: string): Promise<AgentFile> {
  let content: string;
  try {
    content = await readFile(filePath, "utf8");
  } catch (cause) {
    if (isNotFound(cause)) {
      throw new AppError(
        "AGENT_FILE_NOT_FOUND",
        `Le fichier d'agent « ${filePath} » est introuvable. Vérifiez le workspace et le handle, ou recréez l'agent.`,
        { cause },
      );
    }
    throw new AppError(
      "AGENT_FILE_IO",
      `Impossible de lire le fichier d'agent « ${filePath} ». Vérifiez qu'il existe et que chagent a les droits de lecture.`,
      { cause },
    );
  }
  return parseAgentFile(content);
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

export async function writeAgentFile(
  filePath: string,
  file: AgentFile,
): Promise<void> {
  const content = serializeAgentFile(file);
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
      "AGENT_FILE_IO",
      `Impossible d'écrire le fichier d'agent « ${filePath} ». Vérifiez les droits d'écriture du dossier et l'espace disque disponible.`,
      { cause },
    );
  }
}
