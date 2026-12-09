/** Hosts where plain http is acceptable: the instance runs on this Mac or the local network. */
const localHost =
  /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|[a-z0-9-]+\.local|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)$/i;

export type InstanceUrlError = "empty" | "invalid" | "insecure";

/**
 * The instance origin from what a person types: `chagent.teo.dev`,
 * `https://chagent.teo.dev/w/abc` or `localhost:3000`. Https is assumed;
 * plain http is only accepted on this Mac or the local network.
 */
export function instanceOrigin(
  input: string,
): { origin: string } | { error: InstanceUrlError } {
  const trimmed = input.trim();
  if (trimmed === "") return { error: "empty" };
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `${localHost.test(trimmed.split(/[:/]/)[0] ?? "") ? "http" : "https"}://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { error: "invalid" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { error: "invalid" };
  }
  const local = localHost.test(url.hostname);
  if (url.username !== "" || url.password !== "") return { error: "invalid" };
  if (!local && !url.hostname.includes(".")) return { error: "invalid" };
  if (url.protocol === "http:" && !local) {
    return { error: "insecure" };
  }
  return { origin: url.origin };
}

/** The origin without its scheme, as the app shows it: `chagent.teo.dev`. */
export function displayHost(origin: string): string {
  return new URL(origin).host;
}
