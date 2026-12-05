import { z } from "zod";

/** What agents write in `{{vault:name}}`: short, lowercase, no spaces. */
export const agentSecretNameSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,47}$/);

/** A site a login is for: a host, such as `tdac.immigration.go.th`. */
const siteSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9.-]+(:\d+)?$/)
  .max(253);

/** A login kept for the agents (D-096): never its value. */
export const agentSecretViewSchema = z.object({
  name: agentSecretNameSchema,
  description: z.string(),
  sites: z.array(z.string()),
  updatedAt: z.iso.datetime(),
});

export const agentSecretsSchema = z.object({
  secrets: z.array(agentSecretViewSchema),
});

/** Creating one needs its value; changing one may keep it. */
export const saveAgentSecretSchema = z.strictObject({
  description: z.string().trim().max(500),
  sites: z.array(siteSchema).max(10),
  value: z.string().min(1).max(10_000).optional(),
});

export type AgentSecretView = z.infer<typeof agentSecretViewSchema>;
export type SaveAgentSecret = z.infer<typeof saveAgentSecretSchema>;
