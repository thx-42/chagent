import { join } from "node:path";
import { tokenLink } from "../auth/links.ts";
import { isInstalled } from "../auth/setup.ts";
import { issueToken } from "../auth/setup-token.ts";
import { openDatabase } from "../db/database.ts";
import { parseEnv } from "../env.ts";
import { AppError } from "../errors.ts";

try {
  const { dataDir, origin } = parseEnv(process.env);
  const { db, close } = openDatabase(join(dataDir, "chagent.db"));
  try {
    if (!isInstalled(db)) {
      throw new AppError(
        "NOT_INSTALLED",
        "Aucun compte à récupérer. Redémarrez chagent et utilisez le lien d’installation du journal.",
      );
    }
    const link = tokenLink(origin, "recovery", issueToken(db, "recovery"));
    process.stdout.write(
      `Lien de récupération (usage unique, 30 minutes) :\n${link}\n`,
    );
  } finally {
    close();
  }
} catch (error) {
  if (!(error instanceof AppError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
