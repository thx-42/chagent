import { expect, test } from "vitest";
import { linkWikilinks, parseLibraryHref } from "./wiki-markdown.ts";

const links = [{ target: "Thaïlande", path: "Voyages/Thaïlande" }];

test("resolves a known target to a note link, with its alias", () => {
  expect(linkWikilinks("Voir [[Thaïlande|le voyage]]", links)).toBe(
    "Voir [le voyage](#note:Voyages%2FTha%C3%AFlande)",
  );
});

test("keeps the target as the label when there is no alias", () => {
  const body = linkWikilinks("Voir [[Thaïlande]]", links);
  expect(body).toBe("Voir [Thaïlande](#note:Voyages%2FTha%C3%AFlande)");
  expect(parseLibraryHref("#note:Voyages%2FTha%C3%AFlande")).toEqual({
    kind: "note",
    path: "Voyages/Thaïlande",
  });
});

test("offers to create an unresolved target", () => {
  const body = linkWikilinks("Voir [[Bangkok|la ville]]", links);
  expect(body).toBe("Voir [la ville](#new:Bangkok)");
  expect(parseLibraryHref("#new:Bangkok")).toEqual({
    kind: "new",
    target: "Bangkok",
  });
});

test("leaves fenced blocks and inline code untouched", () => {
  const body = [
    "```",
    "[[Thaïlande]]",
    "```",
    "Et `[[Thaïlande]]` dans le code.",
    "Puis [[Thaïlande]].",
  ].join("\n");
  expect(linkWikilinks(body, links)).toBe(
    [
      "```",
      "[[Thaïlande]]",
      "```",
      "Et `[[Thaïlande]]` dans le code.",
      "Puis [Thaïlande](#note:Voyages%2FTha%C3%AFlande).",
    ].join("\n"),
  );
});

test("ignores non-library anchors", () => {
  expect(parseLibraryHref("https://example.org")).toBeNull();
  expect(parseLibraryHref("#another")).toBeNull();
});
