import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { ItemCrypto } from "../safe/fields.ts";
import { humanItemFields, humanItemSecret } from "../safe/human-items.ts";

/**
 * The project's variables with their values, opened in the vault of the
 * person who starts it (D-139, D-155). The values go to the container only:
 * never kept nor logged. An item they cannot use stops the start, naming the
 * variable.
 */
export function projectEnv(
  deps: { db: Database; crypto: ItemCrypto },
  who: { workspaceId: string; userId: string },
  variables: Record<string, string>,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, ref] of Object.entries(variables)) {
    try {
      env[name] = humanItemSecret(humanItemFields(deps, who, ref));
    } catch (error) {
      if (error instanceof AppError && error.code === "SECRET_NOT_FOUND") {
        throw new AppError(
          "PROJECT_VARIABLE_MISSING",
          "projects:errors.variableMissing",
          { params: { name }, cause: error },
        );
      }
      throw error;
    }
  }
  return env;
}
