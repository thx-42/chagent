import type { CardIndex } from "@chagent/shared";
import { Link } from "@tanstack/react-router";

export type IndexedCard = CardIndex["cards"][number];

export const cardScheme = "#card-";

const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `#Préparer le TDAC` becomes a link to its card, longest titles first. */
export function linkCards(part: string, cards: readonly IndexedCard[]) {
  const named = [...cards].sort((a, b) => b.title.length - a.title.length);
  if (named.length === 0) return part;
  const pattern = new RegExp(
    `(^|[^\\w#/[])#(${named.map((card) => escaped(card.title)).join("|")})(?![\\p{L}\\p{N}_])`,
    "gu",
  );
  return part.replace(pattern, (all, lead: string, title: string) => {
    const card = named.find((one) => one.title === title);
    return card ? `${lead}[#${title}](${cardScheme}${card.id})` : all;
  });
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
      className="rounded-sm bg-accent-soft px-1 font-semibold text-accent no-underline"
    >
      ▦ {card.title}
    </Link>
  );
}
