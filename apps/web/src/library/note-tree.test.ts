import type { NoteSummary } from "@chagent/shared";
import { expect, test } from "vitest";
import { buildTree, type NoteTreeNode } from "./note-tree.ts";

function note(path: string): NoteSummary {
  return {
    path,
    title: path.split("/").at(-1) ?? path,
    updatedAt: "2026-12-05T10:00:00.000Z",
    modifiedBy: null,
  };
}

function shape(nodes: readonly NoteTreeNode[]): unknown[] {
  return nodes.map((node) =>
    node.kind === "folder"
      ? { folder: node.name, children: shape(node.children) }
      : { note: node.title },
  );
}

test("groups notes into folders, folders first and alphabetically sorted", () => {
  const tree = buildTree(
    [
      note("Journal"),
      note("Voyages/Thaïlande"),
      note("Voyages/Portugal"),
      note("Personnes/Ada"),
      note("Agenda"),
    ],
    "fr",
  );
  expect(shape(tree)).toEqual([
    { folder: "Personnes", children: [{ note: "Ada" }] },
    {
      folder: "Voyages",
      children: [{ note: "Portugal" }, { note: "Thaïlande" }],
    },
    { note: "Agenda" },
    { note: "Journal" },
  ]);
});

test("keeps a note and a folder with the same name apart", () => {
  const tree = buildTree([note("Voyages"), note("Voyages/Thaïlande")], "fr");
  expect(shape(tree)).toEqual([
    { folder: "Voyages", children: [{ note: "Thaïlande" }] },
    { note: "Voyages" },
  ]);
});

test("sorts accents the locale's way rather than by code point", () => {
  const tree = buildTree([note("Zèbre"), note("École"), note("Église")], "fr");
  expect(shape(tree)).toEqual([
    { note: "École" },
    { note: "Église" },
    { note: "Zèbre" },
  ]);
});
