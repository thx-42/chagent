import {
  defaultLocale,
  type Locale,
  type ProjectToolName,
  projectPathSchema,
  projectToolNames,
} from "@chagent/shared";
import { z } from "zod";
import { perLocale, translate } from "../i18n/i18n.ts";
import type { AgentAction } from "../permissions/authorize.ts";
import type { ToolSpec } from "./tools.ts";

/** A branch or commit name Git reads as such, never as an option. */
const gitName = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9._/~^@{}-]+$/)
  .refine((name) => !name.startsWith("-"));

function gitInputs(locale: Locale, project: z.ZodString) {
  return {
    git_branch: z.object({
      project,
      branch: gitName.describe(translate(locale, "runs:projectTools.branch")),
      create: z
        .boolean()
        .optional()
        .describe(translate(locale, "runs:projectTools.create")),
    }),
    git_reset: z.object({
      project,
      target: gitName.describe(translate(locale, "runs:projectTools.target")),
      mode: z
        .enum(["soft", "mixed"])
        .describe(translate(locale, "runs:projectTools.mode")),
    }),
    git_push: z.object({ project }),
  };
}

function buildInputs(locale: Locale) {
  const project = z
    .string()
    .min(1)
    .max(60)
    .describe(translate(locale, "runs:projectTools.project"));
  const path = projectPathSchema.describe(
    translate(locale, "runs:projectTools.path"),
  );
  const position = z.number().int().min(1).optional();
  return {
    project_bash: z.object({
      project,
      command: z.string().min(1).max(20_000),
      cwd: path.optional(),
      timeoutSeconds: z.number().int().min(1).max(600).optional(),
    }),
    project_read_file: z.object({
      project,
      path,
      offset: position,
      limit: position,
    }),
    project_write_file: z.object({
      project,
      path,
      content: z.string().max(1_000_000),
    }),
    project_edit_file: z.object({
      project,
      path,
      oldText: z.string().min(1).max(100_000),
      newText: z.string().max(100_000),
      replaceAll: z.boolean().optional(),
    }),
    project_apply_patch: z.object({
      project,
      patch: z
        .string()
        .min(1)
        .max(1_000_000)
        .describe(translate(locale, "runs:projectTools.patch")),
    }),
    project_glob: z.object({
      project,
      pattern: z
        .string()
        .min(1)
        .max(500)
        .describe(translate(locale, "runs:projectTools.pattern")),
    }),
    project_grep: z.object({
      project,
      query: z
        .string()
        .min(1)
        .max(200)
        .describe(translate(locale, "runs:projectTools.query")),
      regex: z
        .boolean()
        .optional()
        .describe(translate(locale, "runs:projectTools.regex")),
      caseSensitive: z
        .boolean()
        .optional()
        .describe(translate(locale, "runs:projectTools.caseSensitive")),
    }),
    ...gitInputs(locale, project),
  } satisfies Record<ProjectToolName, z.ZodType>;
}

const inputsByLocale = perLocale(buildInputs);

/** Inputs as the model sees them, for validation only. */
export const projectToolInputs = inputsByLocale[defaultLocale];

const descriptionKeys = {
  project_bash: "runs:projectTools.bash",
  project_read_file: "runs:projectTools.readFile",
  project_write_file: "runs:projectTools.writeFile",
  project_edit_file: "runs:projectTools.editFile",
  project_apply_patch: "runs:projectTools.applyPatch",
  project_glob: "runs:projectTools.glob",
  project_grep: "runs:projectTools.grep",
  git_branch: "runs:projectTools.gitBranch",
  git_reset: "runs:projectTools.gitReset",
  git_push: "runs:projectTools.gitPush",
} as const satisfies Record<ProjectToolName, string>;

function buildSpecs(locale: Locale): Record<string, ToolSpec> {
  const inputs = inputsByLocale[locale];
  return Object.fromEntries(
    projectToolNames.map((name) => [
      name,
      {
        description: translate(locale, descriptionKeys[name]),
        inputSchema: inputs[name],
      },
    ]),
  );
}

const specsByLocale = perLocale(buildSpecs);

/** The project tools, in the model's language. */
export function projectToolSpecs(locale: Locale): Record<string, ToolSpec> {
  return specsByLocale[locale];
}

export const projectToolActions: Record<ProjectToolName, AgentAction> = {
  project_bash: "project.write",
  project_read_file: "project.read",
  project_write_file: "project.write",
  project_edit_file: "project.write",
  project_apply_patch: "project.write",
  project_glob: "project.read",
  project_grep: "project.read",
  git_branch: "project.write",
  git_reset: "project.write",
  git_push: "project.push",
};

export function isProjectTool(name: string): name is ProjectToolName {
  return projectToolNames.some((known) => known === name);
}

/** The call in one line: the project, then the command, path or name. */
export function summarizeProjectCall(
  name: ProjectToolName,
  input: unknown,
): { project: string; summary: string } | undefined {
  const parsed = projectToolInputs[name].safeParse(input);
  if (!parsed.success) return undefined;
  const data: {
    project: string;
    command?: string;
    path?: string;
    pattern?: string;
    query?: string;
    branch?: string;
    target?: string;
  } = parsed.data;
  const what =
    data.command ??
    data.path ??
    data.pattern ??
    data.query ??
    data.branch ??
    data.target ??
    name;
  return { project: data.project, summary: `${data.project}: ${what}` };
}
