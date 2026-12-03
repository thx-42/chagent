import { serve } from "@hono/node-server";
import pino from "pino";
import { createApp } from "./app.ts";
import { parseEnv } from "./env.ts";
import { AppError } from "./errors.ts";

const logger = pino({ name: "chagent" });

try {
  const { listen } = parseEnv(process.env);
  serve(
    { fetch: createApp().fetch, hostname: listen.host, port: listen.port },
    (info) => {
      logger.info({ host: info.address, port: info.port }, "Serveur en écoute");
    },
  ).on("error", (error) => {
    logger.error(
      { err: error },
      "Vérifiez que l’adresse et le port d’écoute sont disponibles.",
    );
    process.exitCode = 1;
  });
} catch (error) {
  if (!(error instanceof AppError)) throw error;
  logger.error({ code: error.code }, error.message);
  process.exitCode = 1;
}
