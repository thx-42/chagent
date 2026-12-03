import { z } from "zod";

export const createWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  icon: z.string().trim().min(1).max(8),
  locale: z.string().min(2).max(35),
  timezone: z.string().refine(isTimeZone, "unknown time zone"),
});

export const workspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  locale: z.string(),
  timezone: z.string(),
});

export const meSchema = z.object({
  user: z.object({
    id: z.string(),
    handle: z.string(),
    displayName: z.string(),
  }),
  workspaces: z.array(workspaceSchema),
});

function isTimeZone(value: string): boolean {
  return Intl.supportedValuesOf("timeZone").includes(value) || value === "UTC";
}

export type CreateWorkspace = z.infer<typeof createWorkspaceSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type Me = z.infer<typeof meSchema>;
