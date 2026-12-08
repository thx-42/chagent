import { z } from "zod";
import { agentTaglineSchema, handleSchema } from "./agent.ts";
import { agentAppearanceSchema } from "./appearance.ts";
import { isSingleIcon } from "./grapheme.ts";

/** The eight colours a workspace may take, faded behind its name. */
export const WORKSPACE_COLORS = [
  "#7b93ff",
  "#34d399",
  "#f472b6",
  "#fbbf24",
  "#f87171",
  "#22d3ee",
  "#a78bfa",
  "#fb923c",
] as const;

export const workspaceColorSchema = z.enum(WORKSPACE_COLORS);

export const createWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  icon: z.string().trim().refine(isSingleIcon, "one letter or emoji"),
  locale: z.string().min(2).max(35),
  timezone: z.string().refine(isTimeZone, "unknown time zone"),
  color: workspaceColorSchema.default("#7b93ff"),
});

export const workspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  locale: z.string(),
  timezone: z.string(),
});

/** The optional parts of a workspace; the code mode is off until it is wanted (D-184). */
export const workspaceFeaturesSchema = z.object({ code: z.boolean() });
export const updateWorkspaceFeaturesSchema = z.strictObject({
  code: z.boolean(),
});
export type WorkspaceFeatures = z.infer<typeof workspaceFeaturesSchema>;

/** What a person changes on their profile; at least one field (D-043). */
export const updateProfileSchema = z
  .strictObject({
    displayName: z.string().trim().min(1).max(64).optional(),
    handle: handleSchema.optional(),
    description: agentTaglineSchema.optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, "nothing to change");

export const profileSchema = z.object({
  id: z.string(),
  handle: z.string(),
  displayName: z.string(),
  /** One line about the person, shown on their profile card. */
  description: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  /** Wide image above the profile card; null for the default colour. */
  bannerUrl: z.string().nullable(),
  /** The cat the person dressed; null until they choose one. */
  appearance: agentAppearanceSchema.nullable(),
});

export const updateAppearanceSchema = z.strictObject({
  appearance: agentAppearanceSchema,
});

export const meSchema = z.object({
  user: profileSchema,
  workspaces: z.array(workspaceSchema),
});

function isTimeZone(value: string): boolean {
  return Intl.supportedValuesOf("timeZone").includes(value) || value === "UTC";
}

export type CreateWorkspace = z.infer<typeof createWorkspaceSchema>;
export type UpdateProfile = z.infer<typeof updateProfileSchema>;
export type UpdateAppearance = z.infer<typeof updateAppearanceSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type Me = z.infer<typeof meSchema>;
