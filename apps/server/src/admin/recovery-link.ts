import { join } from "node:path";
import { defaultLocale } from "@chagent/shared";
import { tokenLink } from "../auth/links.ts";
import { isInstalled } from "../auth/setup.ts";
import { issueToken } from "../auth/setup-token.ts";
import { openDatabase } from "../db/database.ts";
import { parseEnv } from "../env.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";

try {
  const { dataDir, origin } = parseEnv(process.env);
  const { db, close } = openDatabase(join(dataDir, "chagent.db"));
  try {
    if (!isInstalled(db)) {
      throw new AppError(
        "NOT_INSTALLED",
        "common:errors.recovery.notInstalled",
      );
    }
    const link = tokenLink(origin, "recovery", issueToken(db, "recovery"));
    process.stdout.write(
      translate(defaultLocale, "common:errors.recovery.link", { link }),
    );
  } finally {
    close();
  }
} catch (error) {
  if (!(error instanceof AppError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
