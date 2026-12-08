const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LABEL_PREFIX = /^p-([a-z2-7]{26})$/;

/**
 * The domain previews live under (D-170): the configured one, else
 * `localhost` for a local chagent origin, else none at all.
 */
export function previewDomainOf(
  origin: string,
  configured: string | undefined,
): string | undefined {
  const chosen = configured?.trim();
  if (chosen) return chosen;
  if (!URL.canParse(origin)) return undefined;
  return LOCAL_HOSTNAMES.has(new URL(origin).hostname)
    ? "localhost"
    : undefined;
}

/** The label in a `p-<label>.<domain>[:port]` Host header, if it is one. */
export function previewLabelOf(
  host: string | undefined,
  domain: string,
): string | undefined {
  if (host === undefined) return undefined;
  const hostname = host.toLowerCase().replace(/:[0-9]+$/, "");
  const suffix = `.${domain.toLowerCase()}`;
  if (!hostname.endsWith(suffix)) return undefined;
  const prefix = hostname.slice(0, -suffix.length);
  return LABEL_PREFIX.exec(prefix)?.[1];
}

/** A preview's public origin: chagent's protocol and port, its own host. */
export function previewOriginOf(
  origin: string,
  domain: string,
  label: string,
): string {
  const url = new URL(origin);
  url.hostname = `p-${label}.${domain}`;
  return url.origin;
}
