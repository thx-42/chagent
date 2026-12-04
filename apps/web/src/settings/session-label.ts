import { i18n } from "../i18n/i18n.ts";

const browsers: { test: RegExp; label: string }[] = [
  { test: /Edg\//, label: "Edge" },
  { test: /Firefox\//, label: "Firefox" },
  { test: /Chrome\//, label: "Chrome" },
  { test: /Safari\//, label: "Safari" },
];

const devices: { test: RegExp; label: string }[] = [
  { test: /iPhone/, label: "iPhone" },
  { test: /iPad/, label: "iPad" },
  { test: /Android/, label: "Android" },
  { test: /Macintosh|Mac OS X/, label: "Mac" },
  { test: /Windows/, label: "Windows" },
  { test: /Linux/, label: "Linux" },
];

function match(userAgent: string, table: typeof browsers): string {
  return table.find((entry) => entry.test.test(userAgent))?.label ?? "";
}

/** Short readable label for a session, from its user-agent. */
export function describeSession(userAgent: string | null | undefined): string {
  if (!userAgent) return i18n.t("settings:session.unknown");
  const browser = match(userAgent, browsers);
  const device = match(userAgent, devices);
  if (browser && device) {
    return i18n.t("settings:session.label", { browser, device });
  }
  return browser || device || i18n.t("settings:session.unknown");
}
