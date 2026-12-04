import { isIP } from "node:net";
import type { TrustProxy } from "../env.ts";

/** Header read by Better Auth. Whatever a client sends in it is discarded. */
export const clientIpHeader = "x-chagent-client-ip";

function forwardedIp(headers: Headers, trust: TrustProxy): string | undefined {
  if (trust.kind === "cloudflare") {
    return headers.get("cf-connecting-ip")?.trim();
  }
  if (trust.kind === "x-forwarded-for") {
    // Each trusted proxy appends one entry: anything further left is hearsay.
    const entries = headers.get("x-forwarded-for")?.split(",") ?? [];
    return entries.at(-trust.hops)?.trim();
  }
  return undefined;
}

export function withClientIp(
  request: Request,
  trust: TrustProxy,
  remoteAddress: string | undefined,
): Request {
  const headers = new Headers(request.headers);
  const forwarded = forwardedIp(headers, trust);
  const ip = forwarded && isIP(forwarded) ? forwarded : remoteAddress;
  headers.delete(clientIpHeader);
  if (ip) headers.set(clientIpHeader, ip);
  return new Request(request, { headers });
}
