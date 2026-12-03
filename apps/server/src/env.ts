import { isIPv6 } from "node:net";
import { z } from "zod";
import { AppError } from "./errors.ts";

const hostAndPort = /^(\[[0-9a-f:.%\w-]+\]|[a-z0-9_][a-z0-9_.-]*):([0-9]+)$/i;
const listenSchema = z
  .string()
  .default("127.0.0.1:8787")
  .transform((value) => {
    const [, host, port] = hostAndPort.exec(value) ?? [];
    const hostname = host?.startsWith("[") ? host.slice(1, -1) : host;
    return {
      host:
        host?.startsWith("[") && !isIPv6(hostname ?? "") ? undefined : hostname,
      port: Number(port),
    };
  })
  .pipe(
    z.object({
      host: z.string(),
      port: z.number().int().min(1).max(65535),
    }),
  );

const envSchema = z
  .object({ CHAGENT_LISTEN: listenSchema })
  .transform((env) => ({
    listen: env.CHAGENT_LISTEN,
  }));

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new AppError(
      "INVALID_ENV",
      "Définissez CHAGENT_LISTEN au format hôte:port (par exemple 127.0.0.1:8787), avec un port de 1 à 65535.",
    );
  }
  return result.data;
}
