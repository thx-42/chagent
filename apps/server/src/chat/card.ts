import { type Card, cardSchema } from "@chagent/shared";

/** Reads the card column, which only this server writes. */
export function readCard(stored: unknown): Card | null {
  return stored === null ? null : cardSchema.parse(stored);
}
