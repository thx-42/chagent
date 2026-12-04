import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import {
  a2uiMessages,
  type UiCard,
  uiCardSchema,
  uiComponentSchema,
} from "@chagent/shared";
import { z } from "zod";

export const showUiInput = z.object({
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

/** Beyond this, an interface is too big to keep in a message. */
const uiMaxBytes = 64_000;

export type ShownUi = { card: UiCard } | { problem: string };

/** Why the browser's A2UI renderer would reject this card, if it would. */
function rendererProblem(card: UiCard): string | undefined {
  const processor = new MessageProcessor([basicCatalog], async () => undefined);
  try {
    const surface = { surfaceId: "check", catalogId: basicCatalog.id };
    processor.processMessages(a2uiMessages(card, surface));
    return undefined;
  } catch (error) {
    // The reason goes back to the model, which can then fix its call.
    return error instanceof Error ? error.message : String(error);
  } finally {
    processor.dispose();
  }
}

/** A `show_ui` call as a card the browser can draw, or what is wrong in it. */
export function shownUi(input: unknown): ShownUi {
  const parsed = showUiInput.safeParse(input);
  if (!parsed.success) return { problem: z.prettifyError(parsed.error) };
  const card = uiCardSchema.safeParse({
    kind: "ui",
    ...parsed.data,
    data: parsed.data.data ?? {},
  });
  if (!card.success) return { problem: z.prettifyError(card.error) };
  if (JSON.stringify(card.data).length > uiMaxBytes) {
    return { problem: "Interface trop grosse : réduis-la." };
  }
  const problem = rendererProblem(card.data);
  return problem === undefined ? { card: card.data } : { problem };
}

export const uiRefused = (problem: string) =>
  `Interface refusée, rien n’est affiché. Corrige et rappelle \`show_ui\`.\n${problem.slice(0, 2000)}`;
