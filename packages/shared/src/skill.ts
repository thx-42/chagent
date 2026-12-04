import { z } from "zod";

/** A skill folder name: lowercase, digits and dashes. */
export const skillNameSchema = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);

export const skillSummarySchema = z.object({
  name: skillNameSchema,
  description: z.string().min(1).max(1024),
});

export const skillSchema = skillSummarySchema.extend({
  body: z.string().max(50000),
});

export const skillsSchema = z.object({ skills: z.array(skillSummarySchema) });

export const saveSkillSchema = z.strictObject({
  description: z.string().trim().min(1).max(1024),
  body: z.string().max(50000),
});

export type SkillSummary = z.infer<typeof skillSummarySchema>;
export type Skill = z.infer<typeof skillSchema>;
export type SaveSkill = z.infer<typeof saveSkillSchema>;
