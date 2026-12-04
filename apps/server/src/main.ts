import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { createAuth } from "./auth/auth.ts";
import { tokenLink } from "./auth/links.ts";
import { createSetup } from "./auth/setup.ts";
import { issueToken } from "./auth/setup-token.ts";
import { openDatabase } from "./db/database.ts";
import { parseEnv } from "./env.ts";
import { AppError } from "./errors.ts";
import { loadOrCreateKeyFile } from "./key-file.ts";
import { createLogger } from "./logger.ts";
import { openAiCompatibleModel } from "./runs/model.ts";
import { createRunService } from "./runs/service.ts";
import { createSecretRegistry } from "./secret-registry.ts";
import { createVault } from "./vault/vault.ts";
import { loadVaultKey } from "./vault/vault-key.ts";

const registry = createSecretRegistry();
const logger = createLogger({ registry });

try {
  const { listen, dataDir, origin, trustProxy, vaultKey, webDir } = parseEnv(
    process.env,
  );
  const secret = (
    await loadOrCreateKeyFile(join(dataDir, "auth.secret"))
  ).toString("base64");
  const { db, close } = openDatabase(join(dataDir, "chagent.db"));
  const vault = createVault({
    db,
    key: await loadVaultKey({ vaultKey, dataDir }),
    registry,
  });
  const runs = createRunService({
    db,
    vault,
    registry,
    logger,
    modelFactory: openAiCompatibleModel,
  });
  runs.recover();
  const setup = createSetup(db);
  const auth = createAuth({ db, origin, secret, registration: setup.gate });
  if (!setup.isInstalled()) {
    const link = tokenLink(origin, "setup", issueToken(db, "setup"));
    logger.info(`Lien d’installation (usage unique, 24 h) : ${link}`);
  }
  serve(
    {
      fetch: createApp({
        auth,
        setup,
        trustProxy,
        ...(webDir && { webDir }),
        api: { auth, db, origin, dataDir, vault, runs },
        logger,
      }).fetch,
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
