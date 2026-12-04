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
  handleSchema,
  htmlMaxLength,
  uiComponentSchema,
} from "@chagent/shared";
import type { ToolSet } from "ai";
import { z } from "zod";
import { type AgentAction, authorize } from "../permissions/authorize.ts";
import { useSkillInput } from "../skills/use-skill.ts";
import {
  computerToolDescriptions,
  computerToolInputs,
  isComputerTool,
} from "./computer-tools.ts";

const degrees = z.number().int().min(0).max(359);

const lookInput = z
  .object({
    hue: degrees.describe("Couleur du pelage, en degrés (roux 45, bleu 240)"),
    tone: z.enum(catTones),
    pattern: z.enum(catPatterns),
    eyes: z.enum(catEyes),
    mood: z.enum(catMoods),
    head: z.enum(catHeadwear),
    face: z.enum(catEyewear),
    neck: z.enum(catNeckwear),
    accent: degrees.describe("Couleur des accessoires, en degrés"),
  })
  .partial()
  .describe("Seulement les traits de ton chat à changer");

const askInput = z.object({
  question: z.string().min(1).max(500),
  options: z.array(z.string().min(1).max(80)).min(1).max(12),
  multiple: z.boolean().describe("true si plusieurs réponses sont possibles"),
  appearance: lookInput.optional(),
});

const proposeInput = z.object({
  name: z.string().min(1).max(64),
  handle: handleSchema.describe(
    "Identifiant : minuscules, chiffres ou tirets bas, commence par une lettre",
  ),
  title: agentTitleSchema
    .optional()
    .describe(
      "Ton rôle en quelques mots, affiché sous ton nom : « Assistant voyages »",
    ),
  description: agentTaglineSchema.describe(
    "Ce que tu fais, en une ligne, affiché sur ton profil",
  ),
  instructions: z
    .string()
    .max(20000)
    .describe(
      "Ton fichier en Markdown, à la deuxième personne : rôle, personnalité, ce que tu sais de l’humain",
    ),
  appearance: lookInput.optional(),
});

export const askUserInput = z.object({
  question: z.string().min(1).max(500),
  options: z
    .array(z.string().min(1).max(80))
    .max(12)
    .optional()
    .describe(
      "Réponses à cocher, si la question en a ; l’humain peut aussi écrire",
    ),
  multiple: z.boolean().optional(),
});

const showUiInput = z.object({
  title: z.string().min(1).max(120).optional(),
  components: z
    .array(uiComponentSchema)
    .min(1)
    .max(100)
    .describe(
      "Composants A2UI 1.0 à plat ; celui d’id « root » est la racine, les enfants sont désignés par leur id",
    ),
  data: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Données de départ, lues par les liaisons {"@path": "/champ"}'),
});

const showHtmlInput = z.object({
  title: z.string().min(1).max(120).optional(),
  html: z
    .string()
    .min(1)
    .max(htmlMaxLength)
    .describe(
      "Le contenu de <body> : HTML, <style> et <script> ; pas de réseau, sauf scripts et styles de cdn.jsdelivr.net",
    ),
});

/** Beyond this, an interface is too big to keep in a message. */
const uiMaxBytes = 64_000;

const names = [
  "ask_choices",
  "propose_profile",
  "show_ui",
  "show_html",
] as const;
type ToolName = (typeof names)[number];

/** No `execute`: a call only becomes a card for the human to answer. */
export const agentTools = {
  ask_choices: {
    description:
      "Pose une question avec des réponses à cocher, affichées sous ton message.",
    inputSchema: askInput,
  },
  propose_profile: {
    description:
      "Propose ton nom, ton handle, ton rôle et ton apparence. Rien ne change tant que l’humain n’a pas cliqué sur « Appliquer ».",
    inputSchema: proposeInput,
  },
  show_ui: {
    description:
      "Affiche sous ton message une interface faite de composants A2UI 1.0 (formulaire, choix, curseurs, onglets, cartes). Un bouton avec une `action` te renvoie son événement et les données liées.",
    inputSchema: showUiInput,
  },
  show_html: {
    description:
      "Affiche sous ton message une page libre (HTML, CSS, JavaScript) dans un cadre isolé : démonstration, graphique, petite application. `chagent.send(texte)` y envoie un message de l’humain.",
    inputSchema: showHtmlInput,
  },
} satisfies ToolSet;

const useSkill = {
  description:
    "Charge une skill du workspace (listées dans tes consignes) et rend ses instructions.",
  inputSchema: useSkillInput,
};

const askUser = {
  description:
    "Pose une question à l’humain au milieu d’une tâche et attends sa réponse, puis continue. Pour une question qui ne bloque pas ta tâche, préfère `ask_choices`.",
  inputSchema: askUserInput,
};

function computerTools(): Record<string, ToolSpec> {
  return Object.fromEntries(
    computerToolNames.map((name) => [
      name,
      {
        description: computerToolDescriptions[name],
        inputSchema: computerToolInputs[name],
      },
    ]),
  );
}

type ToolSpec = { description: string; inputSchema: z.ZodType };

/** The tools an agent gets: its computer's only when it has one. */
export function toolsFor(header: AgentHeader, computersOnline: boolean) {
  const withComputer = header.computer === true && computersOnline;
  return {
    ...agentTools,
    ask_user: askUser,
    use_skill: useSkill,
    ...(withComputer ? computerTools() : {}),
  } satisfies Record<string, ToolSpec>;
}

/** The same tools, as JSON Schema for a subscription CLI (D-040, D-041). */
export function cliToolSpecs(header: AgentHeader, computersOnline: boolean) {
  return Object.entries(toolsFor(header, computersOnline)).map(
    ([name, spec]: [string, ToolSpec]) => ({
      name,
      description: spec.description,
      inputSchema: z.toJSONSchema(spec.inputSchema),
    }),
  );
}

/** Tools whose call pauses or continues the run, instead of ending it. */
export function runsInLoop(name: string): boolean {
  return name === "ask_user" || name === "use_skill" || isComputerTool(name);
}

const actions: Record<ToolName, AgentAction> = {
  ask_choices: "choices.ask",
  propose_profile: "profile.propose",
  show_ui: "ui.show",
  show_html: "ui.show",
};

function uiCard(input: unknown): Card | undefined {
  const parsed = showUiInput.safeParse(input);
  if (!parsed.success) return undefined;
  const card = cardSchema.safeParse({
    kind: "ui",
    ...parsed.data,
    data: parsed.data.data ?? {},
  });
  if (!card.success) return undefined;
  return JSON.stringify(card.data).length <= uiMaxBytes ? card.data : undefined;
}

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
  if (name === "show_ui") return uiCard(call.input);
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
