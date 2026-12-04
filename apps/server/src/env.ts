import { isIPv6 } from "node:net";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { AppError } from "./errors.ts";
import { decodeKey } from "./key-file.ts";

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

const defaultDataDir = fileURLToPath(new URL("../../../data", import.meta.url));

const originSchema = z
  .url({ protocol: /^https?$/ })
  .default("http://localhost:8787")
  .transform((value) => new URL(value))
  .refine((url) => url.href === `${url.origin}/`)
  .transform((url) => url.origin);

const vaultKeySchema = z
  .string()
  .transform((value, context) => {
    const key = decodeKey(value);
    if (key) return key;
    context.addIssue({ code: "custom", message: "invalid key" });
    return z.NEVER;
  })
  .optional();

export type TrustProxy =
  | { kind: "none" }
  | { kind: "cloudflare" }
  | { kind: "x-forwarded-for"; hops: number };

const trustProxySchema = z
  .string()
  .default("none")
  .transform((value, context): TrustProxy => {
    if (value === "none" || value === "cloudflare") return { kind: value };
    const hops = /^x-forwarded-for:([1-9])$/.exec(value)?.[1];
    if (hops) return { kind: "x-forwarded-for", hops: Number(hops) };
    context.addIssue({ code: "custom", message: "invalid proxy trust" });
    return z.NEVER;
  });

/** A JSON array of strings: the command and its arguments. */
const codexCommandSchema = z
  .string()
  .optional()
  .transform((value, context) => {
    if (value === undefined) return undefined;
    const parsed = z
      .array(z.string().min(1))
      .min(1)
      .safeParse(
        (() => {
          try {
            return JSON.parse(value);
          } catch {
            return undefined;
          }
        })(),
      );
    if (parsed.success) return parsed.data;
    context.addIssue({ code: "custom", message: "invalid command" });
    return z.NEVER;
  });

const envSchema = z
  .object({
    CHAGENT_LISTEN: listenSchema,
    CHAGENT_DATA_DIR: z.string().min(1).default(defaultDataDir),
    CHAGENT_ORIGIN: originSchema,
    CHAGENT_VAULT_KEY: vaultKeySchema,
    CHAGENT_TRUST_PROXY: trustProxySchema,
    CHAGENT_WEB_DIR: z.string().min(1).optional(),
    CHAGENT_SPAWNER_TOKEN_FILE: z.string().min(1).optional(),
    CHAGENT_CODEX_COMMAND: codexCommandSchema,
  })
  .transform((env) => ({
    listen: env.CHAGENT_LISTEN,
    dataDir: resolve(env.CHAGENT_DATA_DIR),
    origin: env.CHAGENT_ORIGIN,
    vaultKey: env.CHAGENT_VAULT_KEY,
    trustProxy: env.CHAGENT_TRUST_PROXY,
    webDir: env.CHAGENT_WEB_DIR ? resolve(env.CHAGENT_WEB_DIR) : undefined,
    /** Shared with the spawner; without it, agents get no computer. */
    spawnerTokenFile: env.CHAGENT_SPAWNER_TOKEN_FILE,
    /** For tests only: another app-server than Codex. */
    codexCommand: env.CHAGENT_CODEX_COMMAND,
  }));

export type Env = z.infer<typeof envSchema>;

const help: Record<string, string> = {
  CHAGENT_CODEX_COMMAND:
    "au format JSON, un tableau de chaînes (réservé aux tests ; laissez-la vide)",
  CHAGENT_LISTEN:
    "au format hôte:port (par exemple 127.0.0.1:8787), avec un port de 1 à 65535",
  CHAGENT_DATA_DIR: "avec le chemin du dossier de données",
  CHAGENT_ORIGIN:
    "avec l'URL publique, sans chemin (par exemple https://chagent.exemple.fr)",
  CHAGENT_VAULT_KEY:
    "avec 32 octets en base64 (openssl rand -base64 32), ou retirez-la",
  CHAGENT_TRUST_PROXY:
    "avec none, cloudflare ou x-forwarded-for:<n> (n de 1 à 9 proxys de confiance)",
  CHAGENT_WEB_DIR:
    "avec le dossier du front compilé (apps/web/dist), ou retirez-la",
  CHAGENT_SPAWNER_TOKEN_FILE:
    "avec le chemin du jeton partagé avec le spawner, ou retirez-la",
};

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = new Set(
      result.error.issues.map((issue) => String(issue.path[0])),
    );
    throw new AppError(
      "INVALID_ENV",
      [...names].map((name) => `Définissez ${name} ${help[name]}.`).join(" "),
    );
  }
  return result.data;
}
