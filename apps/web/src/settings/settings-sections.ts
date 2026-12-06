import { z } from "zod";

/** The settings' sections, grouped and ordered as in the mockup (vision.html). */
export const settingsSections = [
  { id: "profile", group: "account" },
  { id: "security", group: "account" },
  { id: "appearance", group: "account" },
  { id: "notifications", group: "account" },
  { id: "messages", group: "account" },
  { id: "chat", group: "account" },
  { id: "providers", group: "workspace" },
  { id: "computers", group: "workspace" },
  { id: "mcp", group: "workspace" },
  { id: "sensors", group: "workspace" },
] as const;

export type SettingsSection = (typeof settingsSections)[number]["id"];

export const settingsSectionSchema = z.enum(
  settingsSections.map((entry) => entry.id),
);

/** The page's search: which section to show. */
export const meSearchSchema = z.object({
  section: settingsSectionSchema.optional().catch(undefined),
  /** How an MCP authorization ended, and for which server. */
  result: z
    .enum(["connected", "failed", "expired"])
    .optional()
    .catch(undefined),
  server: z.string().max(64).optional().catch(undefined),
  /** How connecting Google Calendar ended. */
  google: z
    .enum(["connected", "refused", "expired"])
    .optional()
    .catch(undefined),
});

/** Which page a section lives on: account, cat, providers, MCP… */
export function settingsPage(
  search: unknown,
): "account" | "chat" | "providers" | "computers" | "mcp" | "sensors" {
  const section = meSearchSchema.parse(search ?? {}).section ?? "profile";
  if (
    section === "chat" ||
    section === "providers" ||
    section === "computers" ||
    section === "mcp" ||
    section === "sensors"
  ) {
    return section;
  }
  return "account";
}
