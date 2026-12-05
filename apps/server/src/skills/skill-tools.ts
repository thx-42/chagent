import type { Locale } from "@chagent/shared";
import type { z } from "zod";
import { editSelfInputFor } from "../agents/edit-self.ts";
import { perLocale, translate } from "../i18n/i18n.ts";
import { listSkillsInput, useSkillInputFor } from "./use-skill.ts";
import { writeSkillInputFor } from "./write-skill.ts";

/** What an agent does with skills, and with its own text zone (tranche 8). */
export const selfToolNames = [
  "list_skills",
  "use_skill",
  "write_skill",
  "edit_self",
];

const specs = perLocale((locale: Locale) => ({
  list_skills: {
    description: translate(locale, "runs:tools.listSkills"),
    inputSchema: listSkillsInput,
  },
  use_skill: {
    description: translate(locale, "runs:tools.useSkill"),
    inputSchema: useSkillInputFor(locale),
  },
  write_skill: {
    description: translate(locale, "runs:tools.writeSkill"),
    inputSchema: writeSkillInputFor(locale),
  },
  edit_self: {
    description: translate(locale, "runs:tools.editSelf"),
    inputSchema: editSelfInputFor(locale),
  },
}));

export function selfToolSpecs(
  locale: Locale,
): Record<string, { description: string; inputSchema: z.ZodType }> {
  return specs[locale];
}
