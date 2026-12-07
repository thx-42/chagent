import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = new URL("..", import.meta.url).pathname;

/** Every source file of the front, tests aside. */
function sources(folder = root): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sources(path);
    const code = /\.(tsx?|css)$/.test(name) && !/\.test\.tsx?$/.test(name);
    return code ? [relative(root, path)] : [];
  });
}

/** The design canvas is rebuilt in tranche 13; it leaves this list then. */
const notYetRedone = new Set([
  // They still define the former names for the canvas above.
  "theme/tokens.css",
  "theme/app.css",
]);

/** Colours drawn on purpose: the cats' own palette. */
const ownColours = new Set([
  "avatar/cat.ts",
  "avatar/cat-accessories.ts",
  // Monaco draws outside our CSS: its theme is the one place that writes colours by hand.
  "projects/ide/monaco-theme.ts",
  // xterm draws on a canvas too: its theme is written by hand, like Monaco's.
  "projects/ide/terminal-theme.ts",
]);

const read = (file: string) => readFileSync(join(root, file), "utf8");

describe("the v1.1 design holds (D-148)", () => {
  const files = sources().filter((file) => !notYetRedone.has(file));

  it("uses no class of the former theme", () => {
    const former = /\b(bg-sunken|text-muted|font-pixel|--font-pixel)\b/;
    expect(files.filter((file) => former.test(read(file)))).toEqual([]);
  });

  it("puts no colour by hand in a component", () => {
    const colour = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])/;
    const components = files.filter(
      (file) => file.endsWith(".tsx") && !ownColours.has(file),
    );
    expect(components.filter((file) => colour.test(read(file)))).toEqual([]);
  });

  it("keeps the orange out", () => {
    const orange = /#(c4501a|ff7a33)/i;
    expect(files.filter((file) => orange.test(read(file)))).toEqual([]);
  });
});
