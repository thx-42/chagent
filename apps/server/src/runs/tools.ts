import {
  type AgentAppearance,
  type AgentHeader,
  type AppearanceChange,
  appearanceChangeSchema,
  type Card,
  cardSchema,
  computerToolNames,
  defaultLocale,
  delegateToolName,
  htmlMaxLength,
  isMcpToolName,
  type Locale,
} from "@chagent/shared";
import type { Schema } from "ai";
import { z } from "zod";
import { chiefSpecs, chiefToolNames } from "../agents/chief-tools.ts";
import { messageAgentInputFor } from "../agents/message-agent.ts";
import { perLocale, translate } from "../i18n/i18n.ts";
import { proposedMcp, proposeMcpInputs } from "../mcp/proposal.ts";
import { type AgentAction, authorize } from "../permissions/authorize.ts";
import { moveOutputInputFor } from "../proactive/move-output-tool.ts";
import { wakeupInputFor } from "../proactive/wakeup-tool.ts";
import {
  draftWorkflowInputFor,
  listWorkflowsInput,
  proposeWorkflowInputFor,
  readWorkflowInputFor,
} from "../proactive/workflow-tools.ts";
import { listSkillsInput, useSkillInputFor } from "../skills/use-skill.ts";
import {
  askUserInput,
  buildAskInput,
  buildAskUserInput,
  buildProposeInput,
} from "./card-inputs.ts";
import {
  computerToolDescriptionsFor,
  computerToolInputsFor,
  isComputerTool,
} from "./computer-tools.ts";
import { delegateSpecs } from "./delegate/spec.ts";
import type { McpRunTool } from "./mcp-catalog.ts";
import { findToolsName, mcpSpecs, zodShape } from "./mcp-specs.ts";
import { shownUi, showUiInputs } from "./show-ui.ts";

/** Ours are validated with zod; a server's tools keep its own JSON Schema. */
export type ToolSpec = { description: string; inputSchema: z.ZodType | Schema };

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

export { askUserInput };

const askInput = buildAskInput(defaultLocale);
const proposeInput = buildProposeInput(defaultLocale);
const showHtmlInput = buildShowHtmlInput(defaultLocale);
const proposeWorkflowInput = proposeWorkflowInputFor(defaultLocale);

const names = [
  "ask_choices",
  "propose_profile",
  "propose_mcp_server",
  "show_ui",
  "show_html",
  "propose_workflow",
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
    propose_mcp_server: {
      description: translate(locale, "runs:tools.proposeMcp"),
      inputSchema: proposeMcpInputs[locale],
    },
    show_ui: {
      description: translate(locale, "runs:tools.showUi"),
      inputSchema: showUiInputs[locale],
    },
    show_html: {
      description: translate(locale, "runs:tools.showHtml"),
      inputSchema: buildShowHtmlInput(locale),
    },
    propose_workflow: {
      description: translate(locale, "runs:tools.proposeWorkflow"),
      inputSchema: proposeWorkflowInputFor(locale),
    },
    list_workflows: {
      description: translate(locale, "runs:tools.listWorkflows"),
      inputSchema: listWorkflowsInput,
    },
    read_workflow: {
      description: translate(locale, "runs:tools.readWorkflow"),
      inputSchema: readWorkflowInputFor(locale),
    },
    draft_workflow: {
      description: translate(locale, "runs:tools.draftWorkflow"),
      inputSchema: draftWorkflowInputFor(locale),
    },
    schedule_wakeup: {
      description: translate(locale, "runs:tools.wakeup"),
      inputSchema: wakeupInputFor(locale),
    },
    move_workflow_output: {
      description: translate(locale, "runs:tools.moveOutput"),
      inputSchema: moveOutputInputFor(locale),
    },
    message_agent: {
      description: translate(locale, "runs:tools.messageAgent"),
      inputSchema: messageAgentInputFor(locale),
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

/** The tools of a computer alone: all a temporary sub-agent gets. */
export function computerSpecs(locale: Locale): Record<string, ToolSpec> {
  return computerToolsByLocale[locale];
}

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
    ...(withComputer ? delegateSpecs(header, locale) : {}),
    ...mcpSpecs(mcp, locale),
    ...(header.manageReports ? chiefSpecs(locale) : {}),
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
  const inLoop = [
    "ask_user",
    "list_skills",
    "use_skill",
    "list_workflows",
    "read_workflow",
    "draft_workflow",
    "message_agent",
    "move_workflow_output",
    "schedule_wakeup",
    ...chiefToolNames,
    findToolsName,
    delegateToolName,
  ];
  return inLoop.includes(name) || isComputerTool(name) || isMcpToolName(name);
}

const actions: Record<ToolName, AgentAction> = {
  ask_choices: "choices.ask",
  propose_profile: "profile.propose",
  propose_mcp_server: "mcp.propose",
  show_ui: "ui.show",
  show_html: "ui.show",
  propose_workflow: "workflow.propose",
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
  if (name === "propose_mcp_server") {
    const proposed = proposedMcp(call.input, defaultLocale);
    return "card" in proposed ? proposed.card : undefined;
  }
  if (name === "propose_workflow") {
    const input = proposeWorkflowInput.safeParse(call.input);
    return input.success ? { kind: "workflow", ...input.data } : undefined;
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
