import { DomUtils, parseDocument } from "htmlparser2";
import { AppError } from "../errors.ts";

type Element = Parameters<typeof DomUtils.getAttributeValue>[0];
type Document = ReturnType<typeof parseDocument>;

/** Elements a human never picks: they draw nothing of their own. */
const unseen = new Set(["script", "style", "noscript", "template", "link"]);

/** Whether an element draws something a human may pick (it is a layer). */
export const isSeen = (element: Element): boolean => !unseen.has(element.name);

/** The attribute that numbers each element of a board as it is served. */
export const markAttribute = "data-cg";

/** What a human may change by hand on an element (D-126). */
export const editableProperties = [
  "color",
  "background",
  "background-color",
  "border",
  "border-radius",
  "padding",
  "margin",
  "gap",
  "width",
  "height",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "text-align",
  "flex-direction",
  "justify-content",
  "align-items",
  "opacity",
  "font-family",
  "font-style",
  "text-decoration",
  "text-transform",
  "border-color",
  "border-width",
  "border-style",
  "box-shadow",
  "filter",
  "backdrop-filter",
  "position",
  "top",
  "left",
  "right",
  "bottom",
  "display",
  "flex-wrap",
  "grid-template-columns",
  "max-width",
  "min-height",
  "object-fit",
  "overflow",
  "z-index",
] as const;
export type EditableProperty = (typeof editableProperties)[number];

export type ElementEdit = {
  /** The element's number, as `data-cg` gave it. */
  id: number;
  /** A property set to "" is taken away. */
  style?: Partial<Record<EditableProperty, string>> | undefined;
  text?: string | undefined;
};

export const parse = (html: string): Document =>
  parseDocument(html, { decodeEntities: false });

export const render = (document: Document): string =>
  DomUtils.getOuterHTML(document, { decodeEntities: false });

/**
 * The body's elements in document order: the same numbers whether the board
 * is being served or edited, since both read the same source.
 */
export function elementsOf(document: Document): Element[] {
  const body = DomUtils.findOne((node) => node.name === "body", document);
  const root = body ? body.children : document.children;
  return DomUtils.findAll(
    (node) => !unseen.has(node.name) && !inUnseen(node),
    root,
  );
}

function inUnseen(node: Element): boolean {
  for (let up = node.parent; up; up = up.parent) {
    if ("name" in up && unseen.has(up.name)) return true;
  }
  return false;
}

/** A board as served to the editor: each element carries its number. */
export function markElements(html: string): string {
  const document = parse(html);
  elementsOf(document).forEach((element, index) => {
    element.attribs[markAttribute] = String(index);
  });
  return render(document);
}

function styleOf(element: Element): Map<string, string> {
  const style = new Map<string, string>();
  for (const part of (element.attribs.style ?? "").split(/;(?![^(]*\))/)) {
    const colon = part.indexOf(":");
    if (colon > 0) {
      style.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
    }
  }
  return style;
}

function setStyle(element: Element, changes: Record<string, string>) {
  const style = styleOf(element);
  for (const [property, value] of Object.entries(changes)) {
    if (value === "") style.delete(property);
    else style.set(property, value);
  }
  const text = [...style].map(([key, value]) => `${key}: ${value}`).join("; ");
  if (text === "") delete element.attribs.style;
  else element.attribs.style = text;
}

function setText(element: Element, text: string) {
  const [only, ...more] = element.children;
  if (!only || more.length > 0 || only.type !== "text" || !("data" in only)) {
    throw new AppError("ARTIFACT_NOT_TEXT", "artifacts:errors.notText");
  }
  only.data = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** A board's source with a human's changes, by element number. */
export function applyEdits(html: string, edits: ElementEdit[]): string {
  const document = parse(html);
  const elements = elementsOf(document);
  for (const edit of edits) {
    const element = elements[edit.id];
    if (!element) {
      throw new AppError("ARTIFACT_NO_ELEMENT", "artifacts:errors.noElement", {
        params: { id: edit.id },
      });
    }
    if (edit.style) setStyle(element, edit.style);
    if (edit.text !== undefined) setText(element, edit.text);
  }
  return render(document);
}

/** How an agent finds an element a comment is about, in its own source. */
export function describeElement(html: string, id: number): string | undefined {
  const element = elementsOf(parse(html))[id];
  if (!element) return undefined;
  const attributes = Object.entries(element.attribs)
    .map(([name, value]) => ` ${name}="${value}"`)
    .join("");
  const text = DomUtils.textContent(element).replace(/\s+/g, " ").trim();
  const shown = text.length > 80 ? `${text.slice(0, 80)}…` : text;
  // Read in a code span: a backtick would end it.
  return `<${element.name}${attributes.slice(0, 300)}>${shown}`.replaceAll(
    "`",
    "'",
  );
}

/** The style group an element belongs to: its `data-style`. */
export function groupOf(html: string, id: number): string | undefined {
  return elementsOf(parse(html))[id]?.attribs["data-style"];
}

/** How many elements of all the boards carry a style group. */
export function countGroup(pages: string[], group: string): number {
  return pages
    .map(
      (html) =>
        elementsOf(parse(html)).filter(
          (element) => element.attribs["data-style"] === group,
        ).length,
    )
    .reduce((sum, count) => sum + count, 0);
}
