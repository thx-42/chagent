import {
  agentTaglineSchema,
  agentTitleSchema,
  catEyes,
  catEyewear,
  catHeadwear,
  catMoods,
  catNeckwear,
  catPatterns,
  catTones,
  defaultLocale,
  handleSchema,
  htmlMaxLength,
  type Locale,
} from "@felis/shared";
import { z } from "zod";
import { translate } from "../i18n/i18n.ts";

const degrees = z.number().int().min(0).max(359);

function buildLookInput(locale: Locale) {
  return z
    .object({
      hue: degrees.describe(translate(locale, "runs:tools.lookHue")),
      tone: z.enum(catTones),
      pattern: z.enum(catPatterns),
      eyes: z.enum(catEyes),
      mood: z.enum(catMoods),
      head: z.enum(catHeadwear),
      face: z.enum(catEyewear),
      neck: z.enum(catNeckwear),
      accent: degrees.describe(translate(locale, "runs:tools.lookAccent")),
    })
    .partial()
    .describe(translate(locale, "runs:tools.look"));
}

export function buildAskInput(locale: Locale) {
  return z.object({
    question: z.string().min(1).max(500),
    options: z.array(z.string().min(1).max(80)).min(1).max(20),
    details: z
      .array(z.string().max(200))
      .max(20)
      .optional()
      .describe(translate(locale, "runs:tools.details")),
    multiple: z.boolean().describe(translate(locale, "runs:tools.multiple")),
    appearance: buildLookInput(locale).optional(),
    looks: z
      .array(buildLookInput(locale))
      .max(12)
      .optional()
      .describe(translate(locale, "runs:tools.looks")),
  });
}

export function buildProposeInput(locale: Locale) {
  return z.object({
    name: z.string().min(1).max(64),
    handle: handleSchema.describe(
      translate(locale, "runs:tools.proposeHandle"),
    ),
    title: agentTitleSchema
      .optional()
      .describe(translate(locale, "runs:tools.proposeTitle")),
    description: agentTaglineSchema.describe(
      translate(locale, "runs:tools.profileDescription"),
    ),
    instructions: z
      .string()
      .max(20000)
      .describe(translate(locale, "runs:tools.proposeInstructions")),
    appearance: buildLookInput(locale).optional(),
  });
}

export function buildAskUserInput(locale: Locale) {
  return z.object({
    question: z.string().min(1).max(500),
    options: z
      .array(z.string().min(1).max(80))
      .max(20)
      .optional()
      .describe(translate(locale, "runs:tools.askOptions")),
    details: z
      .array(z.string().max(200))
      .max(20)
      .optional()
      .describe(translate(locale, "runs:tools.details")),
    multiple: z.boolean().optional(),
  });
}

/** Validation only: the descriptions do not change what is accepted. */
export const askUserInput = buildAskUserInput(defaultLocale);

export function buildShowHtmlInput(locale: Locale) {
  return z.object({
    title: z.string().min(1).max(120).optional(),
    html: z
      .string()
      .min(1)
      .max(htmlMaxLength)
      .describe(translate(locale, "runs:tools.showHtmlBody")),
  });
}
