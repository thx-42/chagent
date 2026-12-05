import { expect, test } from "vitest";
import { resolveLink, wikilinksOf } from "./wikilinks.ts";

test("collects targets with alias, section and folder, without duplicates", () => {
  const markdown = [
    "Voir [[Thaïlande]], [[Thaïlande|le pays]], [[Thaïlande#Plages]].",
    "Aussi [[Voyages/Thaïlande]] et [[Voyages/Thaïlande|voyage]].",
  ].join("\n");
  expect(wikilinksOf(markdown)).toEqual(["Thaïlande", "Voyages/Thaïlande"]);
});

test("ignores links in fenced blocks and inline code", () => {
  const markdown = [
    "Un vrai [[Gardé]].",
    "Du code `[[En ligne]]` et ``[[Double]]``.",
    "```md",
    "[[Bloc]]",
    "```",
    "~~~",
    "[[Tilde]]",
    "~~~",
    "Un dernier [[Aussi gardé#Partie|ici]].",
  ].join("\n");
  expect(wikilinksOf(markdown)).toEqual(["Gardé", "Aussi gardé"]);
});

test("resolves an exact path without case", () => {
  const paths = ["Voyages/Thaïlande", "Autre/Thaïlande", "Plages"];
  expect(resolveLink("voyages/thaïlande", paths)).toBe("Voyages/Thaïlande");
  expect(resolveLink("Voyages/Thaïlande#Plages|alias", paths)).toBe(
    "Voyages/Thaïlande",
  );
});

test("resolves by file name, shortest path then alphabetical", () => {
  const paths = ["B/Note", "A/Note", "Dossier/Profond/Note", "Unique"];
  expect(resolveLink("Note", paths)).toBe("A/Note");
  expect(resolveLink("Unique#Partie", paths)).toBe("Unique");
  expect(resolveLink("Absente", paths)).toBeNull();
});
