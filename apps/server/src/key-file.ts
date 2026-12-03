import { randomBytes } from "node:crypto";
import { link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { AppError } from "./errors.ts";

const KEY_BYTES = 32;

/** Decodes a base64 key of exactly 32 bytes, or returns undefined. */
export function decodeKey(value: string): Buffer | undefined {
  const text = value.trim();
  const key = Buffer.from(text, "base64");
  return key.length === KEY_BYTES && key.toString("base64") === text
    ? key
    : undefined;
}

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && "code" in error && error.code === code;

// Written aside then hard-linked: the key file appears complete or not at all,
// and a concurrent creator never overwrites an existing key.
async function createKeyFile(path: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const draft = `${path}.${randomBytes(6).toString("hex")}.tmp`;
  const content = `${randomBytes(KEY_BYTES).toString("base64")}\n`;
  await writeFile(draft, content, { mode: 0o600, flag: "wx" });
  try {
    await link(draft, path);
  } catch (error) {
    if (!hasCode(error, "EEXIST")) throw error;
  } finally {
    await rm(draft, { force: true });
  }
}

/** Reads the 32-byte key stored at `path`, generating it on first use. */
export async function loadOrCreateKeyFile(path: string): Promise<Buffer> {
  let content: string;
  try {
    content = await readFile(path, "utf8");
  } catch (error) {
    if (!hasCode(error, "ENOENT")) throw error;
    await createKeyFile(path);
    content = await readFile(path, "utf8");
  }
  const key = decodeKey(content);
  if (!key) {
    throw new AppError(
      "INVALID_KEY_FILE",
      `Le fichier de clé « ${path} » est illisible. Restaurez-le depuis une sauvegarde.`,
    );
  }
  return key;
}
