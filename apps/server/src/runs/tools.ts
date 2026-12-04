import {
  type AgentAppearance,
  type AppearanceChange,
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
  handleSchema,
} from "@chagent/shared";
import type { ToolSet } from "ai";
import { z } from "zod";
import { type AgentAction, authorize } from "../permissions/authorize.ts";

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
  description: z.string().max(280),
  instructions: z
    .string()
    .max(20000)
    .describe(
      "Ton fichier en Markdown, à la deuxième personne : rôle, personnalité, ce que tu sais de l’humain",
    ),
  appearance: lookInput.optional(),
});

const names = ["ask_choices", "propose_profile"] as const;
type ToolName = (typeof names)[number];

/** No `execute`: a call only becomes a card for the human to answer. */
export const agentTools: ToolSet = {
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
};

const actions: Record<ToolName, AgentAction> = {
  ask_choices: "choices.ask",
  propose_profile: "profile.propose",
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
