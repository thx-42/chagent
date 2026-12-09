import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Our ed25519 key, written into the app by the release; absent in development (D-199). */
export function updateKey(): string | undefined {
  const path = join(import.meta.dirname, "update-key.pem");
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}
