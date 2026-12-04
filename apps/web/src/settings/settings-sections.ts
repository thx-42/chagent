import { z } from "zod";

/** The settings' sections, grouped and ordered as in the mockup (vision.html). */
export const settingsSections = [
  { id: "profile", group: "account" },
  { id: "security", group: "account" },
  { id: "appearance", group: "account" },
  { id: "chat", group: "account" },
  { id: "providers", group: "workspace" },
  { id: "skills", group: "workspace" },
] as const;

export type SettingsSection = (typeof settingsSections)[number]["id"];

export const settingsSectionSchema = z.enum(
  settingsSections.map((entry) => entry.id),
);

/** The page's search: which section to show. */
export const meSearchSchema = z.object({
  section: settingsSectionSchema.optional().catch(undefined),
});

/** Which page a section lives on: account, cat, providers or skills. */
export function settingsPage(
  search: unknown,
): "account" | "chat" | "providers" | "skills" {
  const section = meSearchSchema.parse(search ?? {}).section ?? "profile";
  if (section === "chat" || section === "providers" || section === "skills") {
    return section;
  }
  return "account";
}
