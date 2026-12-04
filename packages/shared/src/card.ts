import { z } from "zod";
import { handleSchema } from "./agent.ts";
import { agentAppearanceSchema, appearanceChangeSchema } from "./appearance.ts";

/** Answers an agent offers to tick under its question. */
export const choicesCardSchema = z.object({
  kind: z.literal("choices"),
  question: z.string().min(1).max(500),
  options: z.array(z.string().min(1).max(80)).min(1).max(12),
  multiple: z.boolean(),
  /** What the agent's cat would look like so far. */
  appearance: appearanceChangeSchema.optional(),
  /** The human passed it without answering; the agent is told so. */
  dismissed: z.boolean().optional(),
});

/** An identity the agent proposes; nothing changes until a human applies it. */
export const profileCardSchema = z.object({
  kind: z.literal("profile"),
  name: z.string().min(1).max(64),
  handle: handleSchema,
  title: z.string().max(40).optional(),
  description: z.string().max(280),
  instructions: z.string().max(20000),
  appearance: agentAppearanceSchema,
  applied: z.boolean(),
});

/** The components of the A2UI 1.0 basic catalog (D-047). */
export const uiComponentNames = [
  "Row",
  "Column",
  "List",
  "Card",
  "Tabs",
  "Modal",
  "Divider",
  "Text",
  "Image",
  "Icon",
  "Video",
  "AudioPlayer",
  "Button",
  "TextField",
  "CheckBox",
  "ChoicePicker",
  "Slider",
  "DateTimeInput",
] as const;

/** One A2UI component: its other properties depend on its kind. */
export const uiComponentSchema = z.looseObject({
  id: z.string().min(1).max(64),
  component: z.enum(uiComponentNames),
});

/** What a human sent from an interface: the button's event and its data. */
export const uiActionSchema = z.strictObject({
  action: z.string().min(1).max(64),
  context: z.record(z.string(), z.unknown()),
});

/** An interface an agent shows, in A2UI 1.0 (D-047). */
export const uiCardSchema = z.object({
  kind: z.literal("ui"),
  title: z.string().min(1).max(120).optional(),
  /** Flat list, `root` first; children are referred to by id. */
  components: z
    .array(uiComponentSchema)
    .min(1)
    .max(100)
    .refine((list) => list.some((item) => item.id === "root"), {
      message: "a component must have the id root",
    }),
  data: z.record(z.string(), z.unknown()),
  /** The action a human sent from it, once sent. */
  answer: uiActionSchema.optional(),
});

/** Beyond this, generated HTML is too big to keep in a message. */
export const htmlMaxLength = 100_000;

/** What `chagent.send(text)` may send from generated HTML (D-047). */
export const htmlSendMaxLength = 2_000;

/** Free HTML an agent shows, run in a sandboxed frame (D-047). */
export const htmlCardSchema = z.object({
  kind: z.literal("html"),
  title: z.string().min(1).max(120).optional(),
  html: z.string().min(1).max(htmlMaxLength),
  /** How many times the page sent a message, so the model knows. */
  sent: z.number().int().nonnegative().optional(),
});

export const cardSchema = z.discriminatedUnion("kind", [
  choicesCardSchema,
  profileCardSchema,
  uiCardSchema,
  htmlCardSchema,
]);

export const birthSchema = z.strictObject({
  provider: z.string().min(1),
  model: z.string().min(1),
});

export const birthResponseSchema = z.object({
  agentId: z.string(),
  threadId: z.string(),
});

export const applyProfileSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  handle: handleSchema,
  appearance: agentAppearanceSchema,
  /** The proposal being accepted, which also brings its description. */
  messageId: z.string().min(1).optional(),
});

export type ChoicesCard = z.infer<typeof choicesCardSchema>;
export type ProfileCard = z.infer<typeof profileCardSchema>;
export type UiCard = z.infer<typeof uiCardSchema>;
export type UiAction = z.infer<typeof uiActionSchema>;
export type HtmlCard = z.infer<typeof htmlCardSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Birth = z.infer<typeof birthSchema>;
export type BirthResponse = z.infer<typeof birthResponseSchema>;
export type ApplyProfile = z.infer<typeof applyProfileSchema>;
