import { writeFile } from "node:fs/promises";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { tokenLink } from "./links.ts";
import { issueToken } from "./setup-token.ts";

/**
 * A new instance's single-use setup link, in the log; and the token in a file
 * only its owner reads, when the Mac app installs its own instance (D-201).
 */
export async function announceSetup(
  db: Database,
  origin: string,
  tokenFile: string | undefined,
  logger: Logger,
): Promise<void> {
  const token = issueToken(db, "setup");
  if (tokenFile !== undefined) {
    await writeFile(tokenFile, token, { mode: 0o600 });
  }
  logger.info(
    `Setup link (single use, 24 h): ${tokenLink(origin, "setup", token)}`,
  );
}
