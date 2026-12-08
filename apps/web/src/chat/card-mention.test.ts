import { expect, test } from "vitest";
import { hashedCards, type IndexedCard, linkHashes } from "./card-mention.tsx";

const linkCards = (part: string, cards: IndexedCard[]) =>
  linkHashes(part, hashedCards(cards));

const card = (id: string, title: string) => ({
  id,
  title,
  boardId: "b1",
  boardName: "Général",
  columnName: "À faire",
});

test("a #title becomes a link to its card, the longest title first", () => {
  const cards = [card("c1", "Vol"), card("c2", "Vol retour")];
  expect(linkCards("Regarde #Vol retour et #Vol.", cards)).toBe(
    "Regarde [#Vol retour](#card-c2) et [#Vol](#card-c1).",
  );
  expect(linkCards("Pas#Vol ni #Volume", cards)).toBe("Pas#Vol ni #Volume");
});
