import type { UiCard } from "./card.ts";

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
    { version, updateComponents: { surfaceId, components: card.components } },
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
