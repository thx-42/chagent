import { z } from "zod";

/** The settings page's sections, grouped as in the mockup (vision.html). */
export const settingsSections = [
  {
    id: "profil",
    label: "Profil",
    group: "Mon compte",
    hint: "Photo, pseudo, handle",
  },
  {
    id: "chat",
    label: "Mon chat",
    group: "Mon compte",
    hint: "Son pelage, ses accessoires",
  },
  {
    id: "securite",
    label: "Sécurité",
    group: "Mon compte",
    hint: "Passkeys, sessions",
  },
  { id: "apparence", label: "Apparence", group: "Mon compte", hint: "Thème" },
  {
    id: "fournisseurs",
    label: "Fournisseurs",
    group: "Workspace",
    hint: "Clés et abonnements",
  },
] as const;

export type SettingsSection = (typeof settingsSections)[number]["id"];

export const settingsSectionSchema = z.enum(
  settingsSections.map((entry) => entry.id),
);

/** The page's search: which section to show first. */
export const meSearchSchema = z.object({
  section: settingsSectionSchema.optional().catch(undefined),
});
