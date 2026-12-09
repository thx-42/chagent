import { createHash } from "node:crypto";

/** The label that tells which variables a project's container was made with. */
export const ENV_LABEL = "chagent.env";

/**
 * A fingerprint of the variables, to see they changed without comparing
 * `Config.Env`, where the image's own variables mix in. Empty without any,
 * as on containers made before variables were injected.
 */
export function envFingerprint(env: Record<string, string>): string {
  const entries = Object.entries(env).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return "";
  return createHash("sha256").update(JSON.stringify(entries)).digest("hex");
}

/** What the container config carries for the variables: nothing without any. */
export function envConfig(env: Record<string, string> | undefined): {
  Env?: string[];
  labels: Record<string, string>;
} {
  const fingerprint = envFingerprint(env ?? {});
  if (fingerprint === "") return { labels: {} };
  return {
    Env: Object.entries(env ?? {}).map(([name, value]) => `${name}=${value}`),
    labels: { [ENV_LABEL]: fingerprint },
  };
}

/**
 * Whether the container must be made again for these variables. Without any
 * given (nobody started it), it keeps the ones it has.
 */
export function envChanged(
  info: { Config: { Labels?: Record<string, string> | undefined } },
  env: Record<string, string> | undefined,
): boolean {
  if (env === undefined) return false;
  return (info.Config.Labels?.[ENV_LABEL] ?? "") !== envFingerprint(env);
}
