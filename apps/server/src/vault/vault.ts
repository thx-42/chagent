import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { vaultSecret } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { SecretRegistry } from "../secret-registry.ts";
import { formatVaultRef, parseVaultRef } from "./refs.ts";

function secretLocation(workspaceId: string, name: string) {
  return and(
    eq(vaultSecret.workspaceId, workspaceId),
    eq(vaultSecret.name, name),
  );
}

function associatedData(workspaceId: string, name: string): Buffer {
  return Buffer.from(JSON.stringify([workspaceId, name]));
}

export function createVault({
  db,
  key,
  registry,
}: {
  db: Database;
  key: Buffer;
  registry: SecretRegistry;
}) {
  return {
    set(workspaceId: string, name: string, value: string): string {
      const ref = formatVaultRef(name);
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(associatedData(workspaceId, name));
      const ciphertext = Buffer.concat([
        cipher.update(value, "utf8"),
        cipher.final(),
      ]);
      const encrypted = { ciphertext, iv, tag: cipher.getAuthTag() };

      db.insert(vaultSecret)
        .values({
          id: newId(),
          workspaceId,
          name,
          createdAt: new Date(),
          ...encrypted,
        })
        .onConflictDoUpdate({
          target: [vaultSecret.workspaceId, vaultSecret.name],
          set: encrypted,
        })
        .run();
      registry.add(value);
      return ref;
    },
    resolve(workspaceId: string, ref: string): string {
      const name = parseVaultRef(ref);
      const row = db
        .select()
        .from(vaultSecret)
        .where(secretLocation(workspaceId, name))
        .get();
      if (!row) {
        throw new AppError(
          "SECRET_NOT_FOUND",
          "Vérifiez la référence ou enregistrez le secret dans cet espace de travail.",
        );
      }
      let value: string;
      try {
        const decipher = createDecipheriv("aes-256-gcm", key, row.iv, {
          authTagLength: 16,
        });
        decipher.setAAD(associatedData(workspaceId, name));
        decipher.setAuthTag(row.tag);
        value = Buffer.concat([
          decipher.update(row.ciphertext),
          decipher.final(),
        ]).toString("utf8");
      } catch (cause) {
        throw new AppError(
          "SECRET_UNREADABLE",
          "Restaurez la clé du coffre ou enregistrez de nouveau le secret.",
          { cause },
        );
      }
      registry.add(value);
      return value;
    },
    remove(workspaceId: string, name: string): void {
      formatVaultRef(name);
      db.delete(vaultSecret).where(secretLocation(workspaceId, name)).run();
    },
  };
}
