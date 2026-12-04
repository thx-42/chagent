import type { UiCard } from "./card.ts";

/** Labels are drawn as plain text: Markdown marks would show as typed. */
export function plainLabel(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, "$2")
    .replace(/(^|[^\p{L}\p{N}*])\*(?!\s)([^*]+?)\*/gu, "$1$2")
    .replace(/^#{1,6}\s+/, "");
}

type Component = UiCard["components"][number];

const plain = (value: unknown) =>
  typeof value === "string" ? plainLabel(value) : value;

/** Entries of `tabs` and `options`, with their title or label made plain. */
function plainEntries(value: unknown, key: "title" | "label"): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((entry: unknown) =>
    typeof entry === "object" && entry !== null && key in entry
      ? { ...entry, [key]: plain((entry as Record<string, unknown>)[key]) }
      : entry,
  );
}

/** Only a body `Text` renders Markdown; everything else is made plain. */
function plainComponent(component: Component): Component {
  const next: Component = { ...component };
  if ("label" in next) next.label = plain(next.label);
  if ("tabs" in next) next.tabs = plainEntries(next.tabs, "title");
  if ("options" in next) next.options = plainEntries(next.options, "label");
  if (next.component === "Text" && next.variant === "caption") {
    next.text = plain(next.text);
  }
  return next;
}

/** The A2UI 1.0 messages that build a card's surface (D-047). */
export function a2uiMessages(
  card: UiCard,
  surface: { surfaceId: string; catalogId: string },
) {
  const { surfaceId, catalogId } = surface;
  const version = "1.0" as const;
  return [
    {
      version,
      createSurface: { surfaceId, catalogId, sendDataModel: true },
    },
    {
      version,
      updateComponents: {
        surfaceId,
        components: card.components.map(plainComponent),
      },
    },
    {
      version,
      // Once sent, the form shows what was sent.
      updateDataModel: {
        surfaceId,
        path: "/",
        value: { ...card.data, ...card.answer?.context },
      },
    },
  ];
}
