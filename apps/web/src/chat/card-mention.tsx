import type { CardIndex } from "@chagent/shared";
import { Link } from "@tanstack/react-router";

export type IndexedCard = CardIndex["cards"][number];

export const cardScheme = "#card-";

const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Something named with #, and where its link points. */
export type Hashed = { name: string; href: string };

/** `#name` becomes a link, longest names first so that none cuts another. */
export function linkHashes(part: string, entries: readonly Hashed[]) {
  const named = [...entries].sort((a, b) => b.name.length - a.name.length);
  if (named.length === 0) return part;
  const pattern = new RegExp(
    `(^|[^\\w#/[])#(${named.map((entry) => escaped(entry.name)).join("|")})(?![\\p{L}\\p{N}_])`,
    "gu",
  );
  return part.replace(pattern, (all, lead: string, name: string) => {
    const entry = named.find((one) => one.name === name);
    return entry ? `${lead}[#${name}](${entry.href})` : all;
  });
}

/** The cards as # names, linked to their card. */
export function hashedCards(cards: readonly IndexedCard[]): Hashed[] {
  return cards.map((card) => ({
    name: card.title,
    href: `${cardScheme}${card.id}`,
  }));
}

/** A card named in a message: a chip that opens it over its board. */
export function CardMention({
  card,
  workspaceId,
}: {
  card: IndexedCard;
  workspaceId: string;
}) {
  return (
    <Link
      to="/w/$workspaceId/tasks"
      params={{ workspaceId }}
      search={{ board: card.boardId, card: card.id }}
      title={`${card.boardName} › ${card.columnName}`}
      className="font-mono text-accent no-underline"
    >
      ▦ {card.title}
    </Link>
  );
}
