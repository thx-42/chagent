import {
  type AgentAppearance,
  type AgentHeader,
  type AppearanceChange,
  agentTaglineSchema,
  agentTitleSchema,
  appearanceChangeSchema,
  type Card,
  cardSchema,
  catEyes,
  catEyewear,
  catHeadwear,
  catMoods,
  catNeckwear,
  catPatterns,
  catTones,
  computerToolNames,
  defaultLocale,
  handleSchema,
  htmlMaxLength,
  isMcpToolName,
  type Locale,
} from "@chagent/shared";
import type { Schema } from "ai";
import { z } from "zod";
import { perLocale, translate } from "../i18n/i18n.ts";
import { type AgentAction, authorize } from "../permissions/authorize.ts";
import { listSkillsInput, useSkillInputFor } from "../skills/use-skill.ts";
import {
  computerToolDescriptionsFor,
  computerToolInputsFor,
  isComputerTool,
} from "./computer-tools.ts";
import type { McpRunTool } from "./mcp-catalog.ts";
import { findToolsName, mcpSpecs, zodShape } from "./mcp-specs.ts";
import { shownUi, showUiInputs } from "./show-ui.ts";

/** Ours are validated with zod; a server's tools keep its own JSON Schema. */
type ToolSpec = { description: string; inputSchema: z.ZodType | Schema };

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

function buildAskInput(locale: Locale) {
  return z.object({
    question: z.string().min(1).max(500),
    options: z.array(z.string().min(1).max(80)).min(1).max(12),
    multiple: z.boolean().describe(translate(locale, "runs:tools.multiple")),
    appearance: buildLookInput(locale).optional(),
  });
}

function buildProposeInput(locale: Locale) {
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

function buildAskUserInput(locale: Locale) {
  return z.object({
    question: z.string().min(1).max(500),
    options: z
      .array(z.string().min(1).max(80))
      .max(12)
      .optional()
      .describe(translate(locale, "runs:tools.askOptions")),
    multiple: z.boolean().optional(),
  });
}

/** Validation only: the descriptions do not change what is accepted. */
export const askUserInput = buildAskUserInput(defaultLocale);

function buildShowHtmlInput(locale: Locale) {
  return z.object({
    title: z.string().min(1).max(120).optional(),
    html: z
      .string()
      .min(1)
      .max(htmlMaxLength)
      .describe(translate(locale, "runs:tools.showHtmlBody")),
  });
}

const askInput = buildAskInput(defaultLocale);
const proposeInput = buildProposeInput(defaultLocale);
const showHtmlInput = buildShowHtmlInput(defaultLocale);

const names = [
  "ask_choices",
  "propose_profile",
  "show_ui",
  "show_html",
] as const;
type ToolName = (typeof names)[number];

/** No `execute`: a call only becomes a card for the human to answer. */
function buildTools(locale: Locale) {
  return {
    ask_choices: {
      description: translate(locale, "runs:tools.askChoices"),
      inputSchema: buildAskInput(locale),
    },
    propose_profile: {
      description: translate(locale, "runs:tools.proposeProfile"),
      inputSchema: buildProposeInput(locale),
    },
    show_ui: {
      description: translate(locale, "runs:tools.showUi"),
      inputSchema: showUiInputs[locale],
    },
    show_html: {
      description: translate(locale, "runs:tools.showHtml"),
      inputSchema: buildShowHtmlInput(locale),
    },
    ask_user: {
      description: translate(locale, "runs:tools.askUser"),
      inputSchema: buildAskUserInput(locale),
    },
    list_skills: {
      description: translate(locale, "runs:tools.listSkills"),
      inputSchema: listSkillsInput,
    },
    use_skill: {
      description: translate(locale, "runs:tools.useSkill"),
      inputSchema: useSkillInputFor(locale),
    },
  } satisfies Record<string, { description: string; inputSchema: z.ZodType }>;
}

const toolsByLocale = perLocale(buildTools);

function buildComputerTools(locale: Locale): Record<string, ToolSpec> {
  const descriptions = computerToolDescriptionsFor(locale);
  const inputs = computerToolInputsFor(locale);
  return Object.fromEntries(
    computerToolNames.map((name) => [
      name,
      {
        description: descriptions[name],
        inputSchema: inputs[name],
      },
    ]),
  );
}

const computerToolsByLocale = perLocale(buildComputerTools);

export type ToolsOf = {
  header: AgentHeader;
  computersOnline: boolean;
  locale: Locale;
  /** The tools of the agent's MCP servers that it may be offered. */
  mcp?: McpRunTool[] | undefined;
};

/** The tools an agent gets: its computer's only when it has one. */
export function toolsFor({
  header,
  computersOnline,
  locale,
  mcp = [],
}: ToolsOf): Record<string, ToolSpec> {
  const withComputer = header.computer === true && computersOnline;
  return {
    ...toolsByLocale[locale],
    ...(withComputer ? computerToolsByLocale[locale] : {}),
    ...mcpSpecs(mcp, locale),
  };
}

function asJsonSchema(spec: ToolSpec): unknown {
  return spec.inputSchema instanceof z.ZodType
    ? z.toJSONSchema(spec.inputSchema)
    : spec.inputSchema.jsonSchema;
}

/** The properties of a tool's input, as the Claude SDK declares them. */
export function shapeOf(spec: ToolSpec): Record<string, z.ZodType> {
  const schema = spec.inputSchema;
  if (schema instanceof z.ZodObject) return schema.shape;
  return schema instanceof z.ZodType ? {} : zodShape(schema.jsonSchema);
}

/** The same tools, as JSON Schema for a subscription CLI (D-040, D-041). */
export function cliToolSpecs(of: ToolsOf) {
  return Object.entries(toolsFor(of)).map(([name, spec]) => ({
    name,
    description: spec.description,
    inputSchema: asJsonSchema(spec),
  }));
}

/** Tools whose call only becomes a card under the message. */
export function isCardTool(name: string): boolean {
  return names.some((known) => known === name);
}

/** Tools whose call pauses or continues the run, instead of ending it. */
export function runsInLoop(name: string): boolean {
  const inLoop = ["ask_user", "list_skills", "use_skill", findToolsName];
  return inLoop.includes(name) || isComputerTool(name) || isMcpToolName(name);
}

const actions: Record<ToolName, AgentAction> = {
  ask_choices: "choices.ask",
  propose_profile: "profile.propose",
  show_ui: "ui.show",
  show_html: "ui.show",
};

function merged(current: AgentAppearance, change: unknown): AgentAppearance {
  const parsed: AppearanceChange = appearanceChangeSchema.parse(change ?? {});
  const defined = Object.fromEntries(
    Object.entries(parsed).filter(([, value]) => value !== undefined),
  );
  return { ...current, ...defined };
}

/**
 * Turns a tool call into the card to show, once authorized. Returns undefined
 * when the call is unknown, refused or malformed.
 */
export function cardFromCall(
  call: { toolName: string; input: unknown },
  agent: { memberId: string; appearance: AgentAppearance },
): Card | undefined {
  const name = names.find((known) => known === call.toolName);
  if (!name) return undefined;
  const verdict = authorize({
    actorMemberId: agent.memberId,
    action: actions[name],
    targetMemberId: agent.memberId,
  });
  if (verdict !== "allow") return undefined;
  if (name === "show_ui") {
    const shown = shownUi(call.input);
    return "card" in shown ? shown.card : undefined;
  }
  if (name === "show_html") {
    const input = showHtmlInput.safeParse(call.input);
    return input.success ? { kind: "html", ...input.data } : undefined;
  }
  if (name === "ask_choices") {
    const input = askInput.safeParse(call.input);
    return input.success
      ? cardSchema.parse({ kind: "choices", ...input.data })
      : undefined;
  }
  const input = proposeInput.safeParse(call.input);
  if (!input.success) return undefined;
  return cardSchema.parse({
    kind: "profile",
    ...input.data,
    appearance: merged(agent.appearance, input.data.appearance),
    applied: false,
  });
}
