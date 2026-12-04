import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  type AgentAppearance,
  agentAppearanceSchema,
  type Profile,
  type UpdateProfile,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { fileTypeFromBuffer } from "file-type";
import { z } from "zod";
import type { Database } from "../db/database.ts";
import { handle, user } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export const avatarMaxBytes = 512 * 1024;

const mediaTypes = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

const fileNameSchema = z.string().regex(/^[A-Za-z0-9_-]+\.(?:png|jpg|webp)$/);

const extensionSchema = z.enum(["png", "jpg", "webp"]);

function avatarDirectory(dataDir: string): string {
  return join(dataDir, "avatars");
}

/** The bytes decide: a declared content-type alone is not trusted. */
async function imageExtension(contentType: string, bytes: Uint8Array) {
  const detected = await fileTypeFromBuffer(bytes);
  const extension = extensionSchema.safeParse(detected?.ext);
  const declared = contentType.split(";")[0]?.trim().toLowerCase();
  if (!extension.success || mediaTypes[extension.data] !== declared) {
    throw new AppError(
      "INVALID_IMAGE",
      "L'image est invalide. Choisissez un fichier PNG, JPEG ou WebP.",
    );
  }
  return extension.data;
}

function requireAccount(db: Database, userId: string) {
  const account = db.select().from(user).where(eq(user.id, userId)).get();
  if (!account) {
    throw new AppError("UNAUTHENTICATED", "Connectez-vous pour continuer.");
  }
  return account;
}

/** The stored column is a bare file name, never an absolute path. */
export function toAvatarUrl(file: string | null): string | null {
  if (!file || !fileNameSchema.safeParse(file).success) return null;
  return `/api/avatars/${file}`;
}

export function userProfile(db: Database, userId: string): Profile {
  const account = requireAccount(db, userId);
  return {
    id: account.id,
    handle: account.handle,
    displayName: account.name,
    description: account.description,
    avatarUrl: toAvatarUrl(account.image),
    appearance: toAppearance(account.appearance),
  };
}

export function toAppearance(stored: unknown): AgentAppearance | null {
  return stored === null ? null : agentAppearanceSchema.parse(stored);
}

export function updateAppearance(
  db: Database,
  userId: string,
  appearance: AgentAppearance,
): Profile {
  requireAccount(db, userId);
  db.update(user)
    .set({ appearance, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .run();
  return userProfile(db, userId);
}

/**
 * Changes a person's name, handle or description. A new handle takes the
 * old one's place in the shared namespace, in one transaction (D-043).
 */
export function updateProfile(
  db: Database,
  userId: string,
  patch: UpdateProfile,
): Profile {
  const account = requireAccount(db, userId);
  const { handle: wanted, displayName, description } = patch;
  db.transaction((tx) => {
    if (wanted !== undefined && wanted !== account.handle) {
      const taken = tx
        .select()
        .from(handle)
        .where(eq(handle.handle, wanted))
        .get();
      if (taken) {
        throw new AppError(
          "HANDLE_TAKEN",
          `@${wanted} est déjà pris. Choisissez-en un autre.`,
        );
      }
      tx.insert(handle).values({ handle: wanted, userId }).run();
      tx.update(user).set({ handle: wanted }).where(eq(user.id, userId)).run();
      tx.delete(handle).where(eq(handle.handle, account.handle)).run();
    }
    tx.update(user)
      .set({
        ...(displayName !== undefined && { name: displayName }),
        ...(description !== undefined && { description: description || null }),
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId))
      .run();
  });
  return userProfile(db, userId);
}

function isMissingFile(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

async function removeStoredFile(dataDir: string, file: string | null) {
  if (!file || !fileNameSchema.safeParse(file).success) return;
  await rm(join(avatarDirectory(dataDir), file), { force: true });
}

export async function saveAvatar(
  db: Database,
  dataDir: string,
  userId: string,
  contentType: string,
  bytes: Uint8Array,
): Promise<Profile> {
  const extension = await imageExtension(contentType, bytes);
  const account = requireAccount(db, userId);
  const directory = avatarDirectory(dataDir);
  await mkdir(directory, { recursive: true });
  const safeUserId = userId.replace(/[^A-Za-z0-9_-]/g, "");
  const file = `${safeUserId}-${randomUUID()}.${extension}`;
  const temporary = join(directory, `.tmp-${randomUUID()}`);
  try {
    await writeFile(temporary, bytes);
    await rename(temporary, join(directory, file));
    db.update(user)
      .set({ image: file, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .run();
  } catch (error) {
    await rm(temporary, { force: true });
    await rm(join(directory, file), { force: true });
    throw error;
  }
  await removeStoredFile(dataDir, account.image);
  return userProfile(db, userId);
}

export async function removeAvatar(
  db: Database,
  dataDir: string,
  userId: string,
): Promise<Profile> {
  const account = requireAccount(db, userId);
  db.update(user)
    .set({ image: null, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .run();
  await removeStoredFile(dataDir, account.image);
  return userProfile(db, userId);
}

export async function readAvatar(
  dataDir: string,
  file: string,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const parsed = fileNameSchema.safeParse(file);
  if (!parsed.success) {
    throw new AppError("NOT_FOUND", "Photo de profil introuvable.");
  }
  try {
    const bytes = await readFile(join(avatarDirectory(dataDir), parsed.data));
    return {
      bytes: new Uint8Array(bytes),
      contentType:
        mediaTypes[extensionSchema.parse(parsed.data.split(".").at(-1))],
    };
  } catch (error) {
    if (isMissingFile(error)) {
      throw new AppError("NOT_FOUND", "Photo de profil introuvable.");
    }
    throw error;
  }
}
