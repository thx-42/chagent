import {
  computerToolNames,
  defaultLocale,
  type Locale,
  lspActions,
} from "@chagent/shared";
import { z } from "zod";
import { perLocale, translate } from "../i18n/i18n.ts";
import type { AgentAction } from "../permissions/authorize.ts";

export type ComputerToolName = (typeof computerToolNames)[number];

function buildInputs(locale: Locale) {
  const path = z
    .string()
    .min(1)
    .max(4096)
    .describe(translate(locale, "runs:tools.path"));
  const description = z
    .string()
    .max(80)
    .optional()
    .describe(translate(locale, "runs:tools.bashDescription"));
  const timeoutSeconds = z.number().int().min(1).max(600).optional();
  const position = z.number().int().min(1).optional();
  return {
    bash: z.object({
      command: z.string().min(1).max(20_000),
      description,
      cwd: path.optional(),
      timeoutSeconds,
    }),
    read_file: z.object({
      path,
      offset: position.describe(translate(locale, "runs:tools.offset")),
      limit: position.describe(translate(locale, "runs:tools.limit")),
    }),
    write_file: z.object({ path, content: z.string().max(1_000_000) }),
    edit_file: z.object({
      path,
      oldText: z
        .string()
        .min(1)
        .max(100_000)
        .describe(translate(locale, "runs:tools.oldText")),
      newText: z.string().max(100_000),
      replaceAll: z.boolean().optional(),
    }),
    python: z.object({
      code: z.string().min(1).max(100_000),
      description,
      cwd: path.optional(),
      timeoutSeconds,
    }),
    lsp: z.object({
      action: z.enum(lspActions),
      path,
      line: position.describe(translate(locale, "runs:tools.line")),
      column: position,
    }),
  } satisfies Record<ComputerToolName, z.ZodType>;
}

const inputsByLocale = perLocale(buildInputs);

/** Inputs as the model sees them, for validation only. */
export const computerToolInputs = inputsByLocale[defaultLocale];

/** Inputs with their path description, in the model's language. */
export function computerToolInputsFor(
  locale: Locale,
): Record<ComputerToolName, z.ZodType> {
  return inputsByLocale[locale];
}

function buildDescriptions(locale: Locale): Record<ComputerToolName, string> {
  return {
    bash: translate(locale, "runs:tools.bash"),
    read_file: translate(locale, "runs:tools.readFile"),
    write_file: translate(locale, "runs:tools.writeFile"),
    edit_file: translate(locale, "runs:tools.editFile"),
    python: translate(locale, "runs:tools.python"),
    lsp: translate(locale, "runs:tools.lsp"),
  };
}

const descriptionsByLocale = perLocale(buildDescriptions);

/** Tool descriptions in the model's language. */
export function computerToolDescriptionsFor(
  locale: Locale,
): Record<ComputerToolName, string> {
  return descriptionsByLocale[locale];
}

export const computerToolActions: Record<ComputerToolName, AgentAction> = {
  bash: "computer.exec",
  read_file: "computer.read",
  write_file: "computer.write",
  edit_file: "computer.write",
  python: "computer.exec",
  lsp: "computer.read",
};

export function isComputerTool(name: string): name is ComputerToolName {
  return computerToolNames.some((known) => known === name);
}

/**
 * The line shown in the conversation; a command or a script is kept whole, as
 * whoever approves it must read all of it.
 */
export function summarize(name: ComputerToolName, input: unknown): string {
  const parsed = computerToolInputs[name].safeParse(input);
  if (!parsed.success) return name;
  const data: {
    command?: string;
    code?: string;
    action?: string;
    path?: string;
  } = parsed.data;
  if (data.action) return `${data.action} ${data.path}`;
  return data.command ?? data.code ?? data.path ?? name;
}
