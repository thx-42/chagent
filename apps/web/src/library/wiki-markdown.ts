import type { NoteLink } from "@chagent/shared";

const wikilinkPattern = /\[\[([^\]\n]+)\]\]/g;
const inlineCodePattern = /(`+)[\s\S]*?\1/g;
const fencePattern = /^\s{0,3}(`{3,}|~{3,})/;

type Fence = { marker: string; length: number };

/** Where a rendered library link points: an existing note, or a missing one. */
export type LibraryLink =
  | { kind: "note"; path: string }
  | { kind: "new"; target: string };

function fenceAt(line: string): Fence | null {
  const match = fencePattern.exec(line);
  const marker = match?.[1];
  if (!marker) return null;
  return { marker: marker[0] ?? marker, length: marker.length };
}

function outsideInlineCode(
  line: string,
  transform: (text: string) => string,
): string {
  let output = "";
  let cursor = 0;
  for (const match of line.matchAll(inlineCodePattern)) {
    output += transform(line.slice(cursor, match.index));
    output += match[0];
    cursor = match.index + match[0].length;
  }
  return output + transform(line.slice(cursor));
}

/** Applies `map` to every `[[...]]` outside code fences and inline code. */
function mapWikilinks(
  markdown: string,
  map: (inner: string) => string,
): string {
  let fence: Fence | null = null;
  return markdown
    .split("\n")
    .map((line) => {
      const opened = fenceAt(line);
      if (fence) {
        if (
          opened &&
          opened.marker === fence.marker &&
          opened.length >= fence.length
        ) {
          fence = null;
        }
        return line;
      }
      if (opened) {
        fence = opened;
        return line;
      }
      return outsideInlineCode(line, (text) =>
        text.replace(wikilinkPattern, (_full, inner: string) => map(inner)),
      );
    })
    .join("\n");
}

function targetOf(inner: string): string {
  const withoutAlias = inner.split("|")[0] ?? "";
  return (withoutAlias.split("#")[0] ?? "").trim();
}

function aliasOf(inner: string): string {
  const separator = inner.indexOf("|");
  return separator === -1 ? "" : inner.slice(separator + 1).trim();
}

function escapeLabel(text: string): string {
  return text.replace(/[\\[\]]/g, (character) => `\\${character}`);
}

export function noteHref(path: string): string {
  return `#note:${encodeURIComponent(path)}`;
}

export function newHref(target: string): string {
  return `#new:${encodeURIComponent(target)}`;
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseLibraryHref(href: string): LibraryLink | null {
  if (href.startsWith("#note:")) {
    return { kind: "note", path: decode(href.slice("#note:".length)) };
  }
  if (href.startsWith("#new:")) {
    return { kind: "new", target: decode(href.slice("#new:".length)) };
  }
  return null;
}

/**
 * Turns `[[Target|alias]]` into a Markdown link. Resolved targets go to the
 * note; missing ones carry the target so the interface can offer to create it.
 */
export function linkWikilinks(
  body: string,
  links: readonly NoteLink[],
): string {
  const resolved = new Map(
    links.map((link) => [link.target.toLowerCase(), link.path] as const),
  );
  return mapWikilinks(body, (inner) => {
    const target = targetOf(inner);
    if (target === "") return `[[${inner}]]`;
    const alias = aliasOf(inner) || target;
    const path = resolved.get(target.toLowerCase()) ?? null;
    const href = path === null ? newHref(target) : noteHref(path);
    return `[${escapeLabel(alias)}](${href})`;
  });
}
