import { z } from "zod";
import { AppError } from "../errors.ts";

export const secretNameSchema: z.ZodType<string> = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);

function invalidRef(): AppError {
  return new AppError(
    "INVALID_VAULT_REF",
    "Utilisez une référence {{vault:nom}} avec un nom de 1 à 64 caractères. Commencez par une minuscule ASCII ou un chiffre, puis utilisez uniquement des minuscules ASCII, des chiffres, des tirets ou des tirets bas.",
  );
}

export function formatVaultRef(name: string): string {
  if (!secretNameSchema.safeParse(name).success) throw invalidRef();
  return `{{vault:${name}}}`;
}

export function parseVaultRef(ref: string): string {
  const match = /^\{\{vault:([^}]*)\}\}$/.exec(ref);
  const name = secretNameSchema.safeParse(match?.[1]);
  if (!name.success) throw invalidRef();
  return name.data;
}
