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

/** Beyond these, a skill folder is no longer something one reads. */
export const skillFileLimits = { count: 20, bytes: 200_000 } as const;

const segment = "[A-Za-z0-9_][A-Za-z0-9._-]*";

/** A file beside SKILL.md: relative, nothing hidden, three levels at most. */
export const skillFilePathSchema = z
  .string()
  .max(200)
  .regex(new RegExp(`^${segment}(/${segment}){0,2}$`))
  .refine((path) => path.toLowerCase() !== "skill.md");

export const skillFileSchema = z.object({
  path: skillFilePathSchema,
  content: z.string().max(skillFileLimits.bytes),
});

/** A skill with the files of its folder, as the settings show it. */
export const skillDetailSchema = skillSchema.extend({
  files: z.array(skillFileSchema),
});

export const skillsSchema = z.object({ skills: z.array(skillSummarySchema) });

export const saveSkillSchema = z.strictObject({
  description: z.string().trim().min(1).max(1024),
  body: z.string().max(50000),
});

export type SkillSummary = z.infer<typeof skillSummarySchema>;
export type Skill = z.infer<typeof skillSchema>;
export type SkillFile = z.infer<typeof skillFileSchema>;
export type SkillDetail = z.infer<typeof skillDetailSchema>;
export type SaveSkill = z.infer<typeof saveSkillSchema>;
