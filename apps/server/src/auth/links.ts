import type { TokenPurpose } from "./setup-token.ts";

const paths: Record<TokenPurpose, string> = {
  setup: "/installation",
  recovery: "/recuperation",
};

/** The token travels in the fragment, which browsers never send to servers. */
export function tokenLink(
  origin: string,
  purpose: TokenPurpose,
  token: string,
): string {
  return `${origin}${paths[purpose]}#${token}`;
}
