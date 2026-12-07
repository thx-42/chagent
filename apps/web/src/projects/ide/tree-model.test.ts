import { expect, test } from "vitest";
import { languageOf } from "./language.ts";
import { buildTree } from "./tree-model.ts";

test("builds nested folders, folders first, sorted by name", () => {
  const tree = buildTree([
    "package.json",
    "src/main.tsx",
    "README.md",
    "src/lib/a.ts",
    "docs/x.md",
    "src/App.tsx",
  ]);
  expect(tree.map((node) => `${node.kind}:${node.name}`)).toEqual([
    "dir:docs",
    "dir:src",
    "file:package.json",
    "file:README.md",
  ]);
  const src = tree.find((node) => node.name === "src");
  expect(src?.kind === "dir" && src.children.map((c) => c.path)).toEqual([
    "src/lib",
    "src/App.tsx",
    "src/main.tsx",
  ]);
});

test("deduces the language from the extension", () => {
  expect(languageOf("src/App.tsx")).toBe("typescript");
  expect(languageOf("a/b.MJS")).toBe("javascript");
  expect(languageOf("Dockerfile")).toBe("dockerfile");
  expect(languageOf(".gitignore")).toBe("plaintext");
  expect(languageOf("notes.xyz")).toBe("plaintext");
});
