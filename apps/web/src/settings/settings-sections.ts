import { z } from "zod";

/** The settings' sections, grouped and ordered as in the mockup (vision.html). */
export const settingsSections = [
  { id: "profil", label: "Profil", group: "Mon compte" },
  { id: "securite", label: "Sécurité", group: "Mon compte" },
  { id: "apparence", label: "Apparence", group: "Mon compte" },
  { id: "chat", label: "Mon chat", group: "Mon compte" },
  { id: "fournisseurs", label: "Fournisseurs", group: "Workspace" },
] as const;

export type SettingsSection = (typeof settingsSections)[number]["id"];

export const settingsSectionSchema = z.enum(
  settingsSections.map((entry) => entry.id),
);

/** The page's search: which section to show. */
export const meSearchSchema = z.object({
  section: settingsSectionSchema.optional().catch(undefined),
});

/** Which page a section lives on: « Mon compte », « Mon chat » or « Fournisseurs ». */
export function settingsPage(
  search: unknown,
): "compte" | "chat" | "fournisseurs" {
  const section = meSearchSchema.parse(search ?? {}).section ?? "profil";
  if (section === "chat" || section === "fournisseurs") return section;
  return "compte";
}
