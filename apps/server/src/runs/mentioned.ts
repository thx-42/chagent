import { readFile } from "node:fs/promises";
import type { Mentions } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { readMentions } from "../chat/mentions.ts";
import { uploadPath, uploadRows } from "../chat/uploads.ts";
import type { Database } from "../db/database.ts";
import { message } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { readSkill } from "../skills/skill-store.ts";

/** Beyond this, a text file is cut before the agent reads it. */
const textMax = 100_000;

const textual = /^(text\/|application\/(json|xml|yaml))/;

type Where = {
  db: Database;
  dataDir?: string | undefined;
  workspaceId: string;
};

function size(bytes: number): string {
  return bytes < 1024 ? `${bytes} o` : `${Math.round(bytes / 1024)} Ko`;
}

async function filesText(where: Where & { dataDir: string }, ids: string[]) {
  const parts: string[] = [];
  for (const row of uploadRows(where.db, ids)) {
    const head = `Fichier « ${row.name} » (${row.mediaType}, ${size(row.size)})`;
    if (!textual.test(row.mediaType)) {
      parts.push(`${head} : son contenu ne t’est pas lisible ici.`);
      continue;
    }
    const text = (await readFile(uploadPath(where.dataDir, row), "utf8")).slice(
      0,
      textMax,
    );
    const cut = row.size > textMax ? " (début seulement)" : "";
    parts.push(`${head}${cut} :\n\`\`\`\n${text}\n\`\`\``);
  }
  return parts;
}

async function skillsText(where: Where & { dataDir: string }, names: string[]) {
  const parts: string[] = [];
  for (const name of names) {
    try {
      const skill = await readSkill(where.dataDir, where.workspaceId, name);
      parts.push(
        `Skill « ${name} » imposée par l’humain : suis-la pour ce tour.\n\n${skill.body}`,
      );
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      parts.push(
        `Skill « ${name} » demandée, mais introuvable : ${error.message}`,
      );
    }
  }
  return parts;
}

/** What a message's # files and $ skills give the agent to read. */
async function extraFor(
  where: Where & { dataDir: string },
  mentions: Mentions,
) {
  const parts = [
    ...(await filesText(where, mentions.files)),
    ...(await skillsText(where, mentions.skills)),
  ];
  return parts.join("\n\n");
}

/**
 * The text each message of the thread brings besides its body: contents of
 * the files and skills it names (T11, D-049), by message id.
 */
export async function mentionedExtras(
  where: Where,
  threadId: string,
): Promise<Map<string, string>> {
  const extras = new Map<string, string>();
  const { dataDir } = where;
  if (dataDir === undefined) return extras;
  const rows = where.db
    .select({ id: message.id, mentions: message.mentions })
    .from(message)
    .where(eq(message.threadId, threadId))
    .all();
  for (const row of rows) {
    const mentions = readMentions(row.mentions);
    if (mentions.files.length + mentions.skills.length === 0) continue;
    extras.set(row.id, await extraFor({ ...where, dataDir }, mentions));
  }
  return extras;
}
