import { isIPv6 } from "node:net";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultLocale } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "./errors.ts";
import { type TextKey, translate } from "./i18n/i18n.ts";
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

const registryUrlSchema = z
  .string()
  .default("https://registry.modelcontextprotocol.io")
  .transform((value, context) => {
    if (value === "") return undefined;
    if (!z.url({ protocol: /^https?$/ }).safeParse(value).success) {
      context.addIssue({ code: "custom", message: "invalid registry url" });
      return z.NEVER;
    }
    return value.replace(/\/+$/, "");
  });

/** A host name under which each preview gets its own label (D-170). */
const previewDomainSchema = z
  .string()
  .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/)
  .optional();

const envSchema = z
  .object({
    CHAGENT_LISTEN: listenSchema,
    CHAGENT_DATA_DIR: z.string().min(1).default(defaultDataDir),
    CHAGENT_ORIGIN: originSchema,
    CHAGENT_VAULT_KEY: vaultKeySchema,
    CHAGENT_TRUST_PROXY: trustProxySchema,
    CHAGENT_WEB_DIR: z.string().min(1).optional(),
    CHAGENT_NODE_BUNDLE: z.string().min(1).default("/app/chagent-node.mjs"),
    CHAGENT_SPAWNER_TOKEN_FILE: z.string().min(1).optional(),
    CHAGENT_SETUP_TOKEN_FILE: z.string().min(1).optional(),
    CHAGENT_CODEX_COMMAND: codexCommandSchema,
    CHAGENT_MCP_REGISTRY_URL: registryUrlSchema,
    CHAGENT_PREVIEW_DOMAIN: previewDomainSchema,
    CHAGENT_PREVIEW_PORT: z.coerce.number().int().min(1).max(65_535).optional(),
  })
  .transform((env) => ({
    listen: env.CHAGENT_LISTEN,
    dataDir: resolve(env.CHAGENT_DATA_DIR),
    origin: env.CHAGENT_ORIGIN,
    vaultKey: env.CHAGENT_VAULT_KEY,
    trustProxy: env.CHAGENT_TRUST_PROXY,
    webDir: env.CHAGENT_WEB_DIR ? resolve(env.CHAGENT_WEB_DIR) : undefined,
    /** The single-file spawner installed on SSH machines. */
    nodeBundle: resolve(env.CHAGENT_NODE_BUNDLE),
    /** Shared with the spawner; without it, agents get no computer. */
    spawnerTokenFile: env.CHAGENT_SPAWNER_TOKEN_FILE,
    /** The Mac app reads the setup token here to install its own instance (D-201). */
    setupTokenFile: env.CHAGENT_SETUP_TOKEN_FILE,
    /** For tests only: another app-server than Codex. */
    codexCommand: env.CHAGENT_CODEX_COMMAND,
    /** The official MCP registry; undefined disables the daily sync. */
    mcpRegistryUrl: env.CHAGENT_MCP_REGISTRY_URL,
    /** Projects' previews; undefined: `localhost` for a local origin, else none. */
    previewDomain: env.CHAGENT_PREVIEW_DOMAIN,
    /** Previews' port when chagent's own is another server's (dev: Vite). */
    previewPort: env.CHAGENT_PREVIEW_PORT,
  }));

export type Env = z.infer<typeof envSchema>;

const help: Record<string, TextKey> = {
  CHAGENT_CODEX_COMMAND: "common:env.CHAGENT_CODEX_COMMAND",
  CHAGENT_LISTEN: "common:env.CHAGENT_LISTEN",
  CHAGENT_DATA_DIR: "common:env.CHAGENT_DATA_DIR",
  CHAGENT_ORIGIN: "common:env.CHAGENT_ORIGIN",
  CHAGENT_VAULT_KEY: "common:env.CHAGENT_VAULT_KEY",
  CHAGENT_TRUST_PROXY: "common:env.CHAGENT_TRUST_PROXY",
  CHAGENT_WEB_DIR: "common:env.CHAGENT_WEB_DIR",
  CHAGENT_NODE_BUNDLE: "common:env.CHAGENT_NODE_BUNDLE",
  CHAGENT_SPAWNER_TOKEN_FILE: "common:env.CHAGENT_SPAWNER_TOKEN_FILE",
  CHAGENT_SETUP_TOKEN_FILE: "common:env.CHAGENT_SETUP_TOKEN_FILE",
  CHAGENT_MCP_REGISTRY_URL: "common:env.CHAGENT_MCP_REGISTRY_URL",
  CHAGENT_PREVIEW_DOMAIN: "common:env.CHAGENT_PREVIEW_DOMAIN",
  CHAGENT_PREVIEW_PORT: "common:env.CHAGENT_PREVIEW_PORT",
};

/** Startup errors are read by the operator, in the default language. */
function envDetails(names: Iterable<string>): string {
  return [...names]
    .map((name) =>
      translate(defaultLocale, "common:errors.envVariable", {
        name,
        help: translate(defaultLocale, help[name] ?? "common:env.unknown"),
      }),
    )
    .join(" ");
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = new Set(
      result.error.issues.map((issue) => String(issue.path[0])),
    );
    throw new AppError("INVALID_ENV", "common:errors.invalidEnv", {
      params: { details: envDetails(names) },
    });
  }
  return result.data;
}
