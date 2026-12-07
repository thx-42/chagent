import { expect, test } from "vitest";
import { groupMatches, highlight } from "./search-model.ts";

test("groups matches by file and splits the folder from the name", () => {
  const groups = groupMatches([
    { path: "src/a.ts", line: 1, column: 1, text: "x" },
    { path: "README.md", line: 2, column: 1, text: "y" },
    { path: "src/a.ts", line: 9, column: 4, text: "z" },
  ]);

  expect(groups.map((g) => [g.path, g.name, g.dir, g.matches.length])).toEqual([
    ["src/a.ts", "a.ts", "src", 2],
    ["README.md", "README.md", "", 1],
  ]);
});

test("marks every occurrence, ignoring case unless asked, a literal dot staying literal", () => {
  const options = { caseSensitive: false, regex: false };

  expect(highlight("Foo.bar foo-bar", "foo.", options)).toEqual([
    { text: "Foo.", hit: true },
    { text: "bar foo-bar", hit: false },
  ]);
  expect(
    highlight("Foo foo", "foo", { caseSensitive: true, regex: false }),
  ).toEqual([
    { text: "Foo ", hit: false },
    { text: "foo", hit: true },
  ]);
});

test("reads the query as a regular expression, and leaves a broken one unmarked", () => {
  expect(
    highlight("a1 b22", "\\d+", { caseSensitive: false, regex: true }),
  ).toEqual([
    { text: "a", hit: false },
    { text: "1", hit: true },
    { text: " b", hit: false },
    { text: "22", hit: true },
  ]);
  expect(highlight("a(", "(", { caseSensitive: false, regex: true })).toEqual([
    { text: "a(", hit: false },
  ]);
});
