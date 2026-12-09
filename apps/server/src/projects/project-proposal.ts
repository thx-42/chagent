import {
  customLimits,
  defaultLocale,
  type Locale,
  type ProjectCard,
  projectCardSchema,
  projectSizeSchema,
} from "@chagent/shared";
import { z } from "zod";
import { perLocale, translate } from "../i18n/i18n.ts";
import type { ToolSpec } from "../runs/tools.ts";

const mebibyte = 1024 ** 2;
const gibibyte = 1024 ** 3;

export const proposeProjectToolName = "propose_project";

function buildInput(locale: Locale) {
  const text = (key: string) =>
    translate(locale, `runs:tools.project.${key}` as "runs:tools.project.name");
  return z.object({
    name: z.string().min(1).max(60).describe(text("name")),
    reason: z.string().max(280).optional().describe(text("reason")),
    size: projectSizeSchema.describe(text("size")),
    custom: z
      .object({
        cpus: z
          .number()
          .min(customLimits.minCpus)
          .max(customLimits.maxCpus)
          .multipleOf(0.25),
        memoryMb: z
          .int()
          .min(customLimits.minMemoryBytes / mebibyte)
          .max(customLimits.maxMemoryBytes / mebibyte),
        diskGb: z
          .int()
          .min(customLimits.minDiskBytes / gibibyte)
          .max(customLimits.maxDiskBytes / gibibyte),
      })
      .optional()
      .describe(text("custom")),
    idleMinutes: z
      .union([z.literal(15), z.literal(60), z.literal(240), z.null()])
      .optional()
      .describe(text("idleMinutes")),
    cloneUrl: z.url().max(500).optional().describe(text("cloneUrl")),
  });
}

/** The `propose_project` input, described in the model's language. */
const proposeProjectInputs = perLocale(buildInput);

/** Offered only where projects can run: with a spawner. */
export function proposeProjectSpecs(locale: Locale): Record<string, ToolSpec> {
  return {
    [proposeProjectToolName]: {
      description: translate(locale, "runs:tools.proposeProject"),
      inputSchema: proposeProjectInputs[locale],
    },
  };
}

export type ProposedProject = { card: ProjectCard } | { problem: string };

/** A `propose_project` call as the card a human reviews, or what is wrong. */
export function proposedProject(
  input: unknown,
  locale: Locale,
): ProposedProject {
  const parsed = proposeProjectInputs[defaultLocale].safeParse(input);
  if (!parsed.success) return { problem: z.prettifyError(parsed.error) };
  const { name, reason, size, custom, idleMinutes, cloneUrl } = parsed.data;
  if (size === "custom" && !custom) {
    return { problem: translate(locale, "runs:model.projectCustomMissing") };
  }
  const card = projectCardSchema.safeParse({
    kind: "project",
    name,
    size,
    idleMinutes: idleMinutes === undefined ? 60 : idleMinutes,
    ...(reason && { reason }),
    ...(cloneUrl && { cloneUrl }),
    ...(size === "custom" &&
      custom && {
        custom: {
          cpus: custom.cpus,
          memoryBytes: custom.memoryMb * mebibyte,
          diskBytes: custom.diskGb * gibibyte,
        },
      }),
  });
  return card.success
    ? { card: card.data }
    : { problem: z.prettifyError(card.error) };
}

/** What to tell a model whose proposal cannot become a card, if so. */
export function projectProposalRefusal(
  input: unknown,
  locale: Locale,
): string | undefined {
  const proposed = proposedProject(input, locale);
  return "problem" in proposed
    ? translate(locale, "runs:model.projectRefused", proposed)
    : undefined;
}
