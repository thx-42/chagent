import { computerToolNames, defaultLocale, type Locale } from "@chagent/shared";
import { z } from "zod";
import type { ComputerAccess } from "../computers/access.ts";
import { perLocale, translate } from "../i18n/i18n.ts";
import type { AgentAction } from "../permissions/authorize.ts";

export type ComputerToolName = (typeof computerToolNames)[number];

function buildInputs(locale: Locale) {
  const path = z
    .string()
    .min(1)
    .max(4096)
    .describe(translate(locale, "runs:tools.path"));
  return {
    bash: z.object({
      command: z.string().min(1).max(20_000),
      description: z
        .string()
        .max(80)
        .optional()
        .describe(translate(locale, "runs:tools.bashDescription")),
      cwd: path.optional(),
      timeoutSeconds: z.number().int().min(1).max(600).optional(),
    }),
    read_file: z.object({ path }),
    write_file: z.object({ path, content: z.string().max(1_000_000) }),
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
};

export function isComputerTool(name: string): name is ComputerToolName {
  return computerToolNames.some((known) => known === name);
}

/** The line shown in the conversation. */
export function summarize(name: ComputerToolName, input: unknown): string {
  const parsed = computerToolInputs[name].safeParse(input);
  if (!parsed.success) return name;
  const data: { command?: string; path?: string } = parsed.data;
  return data.command ?? data.path ?? name;
}

export type ToolOutcome = {
  /** What goes back to the model. */
  forModel: string;
  /** What a human sees when the line is unfolded. */
  display: string;
  exitCode: number | null;
  failed: boolean;
};

const shown = 8000;

export function cut(text: string, locale: Locale): string {
  return text.length > shown
    ? `${text.slice(0, shown)}\n${translate(locale, "runs:tools.truncated")}`
    : text;
}

async function runBash(
  access: ComputerAccess,
  agentId: string,
  input: z.infer<(typeof computerToolInputs)["bash"]>,
  locale: Locale,
): Promise<ToolOutcome> {
  const result = await access.exec(agentId, {
    command: input.command,
    cwd: input.cwd,
    timeoutMs: (input.timeoutSeconds ?? 120) * 1000,
  });
  const output = [result.stdout, result.stderr].filter(Boolean).join("\n");
  const notes = [
    result.truncated ? translate(locale, "runs:tools.outputCut") : "",
    result.timedOut ? translate(locale, "runs:tools.timedOut") : "",
  ].filter(Boolean);
  const forModel = [
    translate(locale, "runs:tools.exitCode", { code: result.exitCode }),
    ...notes,
    result.stdout && `stdout:\n${result.stdout}`,
    result.stderr && `stderr:\n${result.stderr}`,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    forModel,
    display: cut([output, ...notes].filter(Boolean).join("\n"), locale),
    exitCode: result.exitCode,
    failed: result.exitCode !== 0,
  };
}

/** Runs an allowed call. Throws when the computer cannot be reached. */
export async function runComputerTool(
  access: ComputerAccess,
  agentId: string,
  call: { toolName: ComputerToolName; input: unknown },
  locale: Locale,
): Promise<ToolOutcome> {
  if (call.toolName === "bash") {
    const input = computerToolInputs.bash.parse(call.input);
    return runBash(access, agentId, input, locale);
  }
  if (call.toolName === "read_file") {
    const input = computerToolInputs.read_file.parse(call.input);
    const read = await access.readFile(agentId, {
      path: input.path,
      maxBytes: 1_000_000,
    });
    const note = read.truncated
      ? `\n${translate(locale, "runs:tools.fileTruncated")}`
      : "";
    return {
      forModel: `${read.content}${note}`,
      display: cut(read.content, locale),
      exitCode: null,
      failed: false,
    };
  }
  const input = computerToolInputs.write_file.parse(call.input);
  const written = await access.writeFile(agentId, input);
  const forModel = translate(locale, "runs:tools.bytesWritten", {
    bytes: written.bytes,
    path: input.path,
  });
  return { forModel, display: forModel, exitCode: null, failed: false };
}
