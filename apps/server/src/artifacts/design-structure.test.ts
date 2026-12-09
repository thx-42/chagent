import { expect, test } from "vitest";
import { AppError } from "../errors.ts";
import {
  applyStructure,
  applyStructures,
  layersOf,
  type StructureOp,
} from "./design-structure.ts";

const source =
  "<html><body><main><h1>Titre</h1><p>Texte</p></main></body></html>";

/** The code of the AppError an operation raises, or "NONE". */
function codeOf(op: StructureOp): string {
  try {
    applyStructure(source, op);
  } catch (error) {
    if (error instanceof AppError) return error.code;
    throw error;
  }
  return "NONE";
}

test("remove takes the element and its children away", () => {
  const result = applyStructure(source, { op: "remove", id: 0 });
  expect(result).toBe("<html><body></body></html>");
  expect(layersOf(result)).toEqual([]);
});

test("duplicate inserts a deep copy right after the original", () => {
  const result = applyStructure(source, { op: "duplicate", id: 2 });
  expect(result).toBe(
    "<html><body><main><h1>Titre</h1><p>Texte</p><p>Texte</p></main></body></html>",
  );
  expect(
    layersOf(result).map(({ id, tag, parent }) => ({ id, tag, parent })),
  ).toEqual([
    { id: 0, tag: "main", parent: null },
    { id: 1, tag: "h1", parent: 0 },
    { id: 2, tag: "p", parent: 0 },
    { id: 3, tag: "p", parent: 0 },
  ]);
});

test("hide puts the boolean attribute on and takes it off", () => {
  const hidden = applyStructure(source, { op: "hide", id: 0, hidden: true });
  expect(hidden).toBe(
    "<html><body><main hidden><h1>Titre</h1><p>Texte</p></main></body></html>",
  );
  expect(layersOf(hidden)[0]?.hidden).toBe(true);
  expect(applyStructure(hidden, { op: "hide", id: 0, hidden: false })).toBe(
    source,
  );
});

test("rename stores a cleaned name, and refuses an empty one", () => {
  const result = applyStructure(source, {
    op: "rename",
    id: 1,
    name: "  Titre principal  ",
  });
  expect(result).toBe(
    '<html><body><main><h1 data-name="Titre principal">Titre</h1><p>Texte</p></main></body></html>',
  );
  expect(layersOf(result)[1]?.name).toBe("Titre principal");
  expect(codeOf({ op: "rename", id: 1, name: "   " })).toBe(
    "ARTIFACT_BAD_NAME",
  );
});

test("move places the element at the given index and renumbers the layers", () => {
  const result = applyStructure(source, {
    op: "move",
    id: 2,
    parent: 0,
    index: 0,
  });
  expect(result).toBe(
    "<html><body><main><p>Texte</p><h1>Titre</h1></main></body></html>",
  );
  expect(layersOf(result).map((layer) => layer.tag)).toEqual([
    "main",
    "p",
    "h1",
  ]);
});

test("move refuses a parent inside the element", () => {
  expect(codeOf({ op: "move", id: 0, parent: 1, index: 0 })).toBe(
    "ARTIFACT_BAD_MOVE",
  );
});

test("insert escapes the text of a text layer", () => {
  const result = applyStructure(source, {
    op: "insert",
    kind: "text",
    parent: 0,
    index: 1,
    name: "Note",
    text: "a <b> & c",
  });
  expect(result).toBe(
    '<html><body><main><h1>Titre</h1><p data-name="Note">a &lt;b&gt; &amp; c</p><p>Texte</p></main></body></html>',
  );
  expect(layersOf(result)[2]).toEqual({
    id: 2,
    tag: "p",
    name: "Note",
    hidden: false,
    parent: 0,
  });
});

test("insert builds a rect or a frame, under the body if asked", () => {
  const rect = applyStructure(source, {
    op: "insert",
    kind: "rect",
    parent: -1,
    index: 1,
    name: "Boîte",
  });
  expect(rect).toContain(
    '<div data-name="Boîte" style="width: 120px; height: 80px; background: #d4d4d8; border-radius: 8px"></div>',
  );
  expect(layersOf(rect).map(({ tag, parent }) => ({ tag, parent }))).toEqual([
    { tag: "main", parent: null },
    { tag: "h1", parent: 0 },
    { tag: "p", parent: 0 },
    { tag: "div", parent: null },
  ]);
});

test("an unknown number is refused, like a hand edit", () => {
  expect(codeOf({ op: "remove", id: 9 })).toBe("ARTIFACT_NO_ELEMENT");
});

test("several changes at once name the elements as they were before any", () => {
  const result = applyStructures(
    "<html><body><h1>A</h1><p>B</p><p>C</p></body></html>",
    [
      { op: "remove", id: 0 },
      { op: "hide", id: 2, hidden: true },
      { op: "duplicate", id: 1 },
    ],
  );
  expect(result).toBe(
    "<html><body><p>B</p><p>B</p><p hidden>C</p></body></html>",
  );
});

test("an index counts the layers only, not the scripts between them", () => {
  const result = applyStructure(
    "<html><body><script>1</script><h1>A</h1><p>B</p></body></html>",
    { op: "move", id: 1, parent: -1, index: 0 },
  );
  expect(result).toBe(
    "<html><body><script>1</script><p>B</p><h1>A</h1></body></html>",
  );
});

test("insert lays a pencil drawing over the board, refused without its line", () => {
  const drawn = applyStructure(source, {
    op: "insert",
    kind: "drawing",
    parent: -1,
    index: 1,
    name: "Tracé",
    drawing: {
      d: "M 2 2 Q 10 4 20 12",
      x: 40,
      y: 30,
      w: 22,
      h: 14,
      stroke: "var(--accent)",
      width: 3,
    },
  });
  expect(drawn).toContain(
    '<svg data-name="Tracé" width="22" height="14" viewBox="0 0 22 14" style="position: absolute; left: 40px; top: 30px; overflow: visible"><path d="M 2 2 Q 10 4 20 12" style="fill: none; stroke: var(--accent); stroke-width: 3px; stroke-linecap: round; stroke-linejoin: round"/></svg>',
  );
  expect(layersOf(drawn).at(-2)).toMatchObject({ tag: "svg", name: "Tracé" });
  expect(
    codeOf({ op: "insert", kind: "drawing", parent: -1, index: 0, name: "x" }),
  ).toBe("ARTIFACT_BAD_DRAWING");
});
