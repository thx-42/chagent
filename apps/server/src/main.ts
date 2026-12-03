import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { createAuth } from "./auth/auth.ts";
import { closedRegistration } from "./auth/registration.ts";
import { openDatabase } from "./db/database.ts";
import { parseEnv } from "./env.ts";
import { AppError } from "./errors.ts";
import { loadOrCreateKeyFile } from "./key-file.ts";
import { createLogger } from "./logger.ts";
import { createSecretRegistry } from "./secret-registry.ts";

const registry = createSecretRegistry();
const logger = createLogger({ registry });

try {
  const { listen, dataDir, origin } = parseEnv(process.env);
  const secret = (
    await loadOrCreateKeyFile(join(dataDir, "auth.secret"))
  ).toString("base64");
  const { db, close } = openDatabase(join(dataDir, "chagent.db"));
  const auth = createAuth({
    db,
    origin,
    secret,
    registration: closedRegistration,
  });
  serve(
    {
      fetch: createApp({ auth }).fetch,
      hostname: listen.host,
      port: listen.port,
    },
    (info) => {
      logger.info({ host: info.address, port: info.port }, "Serveur en écoute");
    },
  ).on("error", (error) => {
    logger.error(
      { err: error },
      "Vérifiez que l’adresse et le port d’écoute sont disponibles.",
    );
    close();
    process.exitCode = 1;
  });
} catch (error) {
  if (!(error instanceof AppError)) throw error;
  logger.error({ code: error.code }, error.message);
  process.exitCode = 1;
}
