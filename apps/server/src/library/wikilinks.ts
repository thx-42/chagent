const wikilinkPattern = /\[\[([^\]\n]+)\]\]/g;
const inlineCodePattern = /(`+)[\s\S]*?\1/g;
const fencePattern = /^\s{0,3}(`{3,}|~{3,})/;

type Fence = { marker: string; length: number };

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

/** Applies `map` to the inside of every `[[...]]` outside code blocks and inline code. */
export function mapWikilinks(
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
        text.replace(wikilinkPattern, (_full, inner: string) => {
          return `[[${map(inner)}]]`;
        }),
      );
    })
    .join("\n");
}

/** The note name of a link: alias and section removed, surrounding spaces trimmed. */
export function linkTarget(inner: string): string {
  const withoutAlias = inner.split("|")[0] ?? "";
  return (withoutAlias.split("#")[0] ?? "").trim();
}

/** Targets of `[[...]]` links, in order, without duplicates. */
export function wikilinksOf(markdown: string): string[] {
  const targets = new Set<string>();
  mapWikilinks(markdown, (inner) => {
    const target = linkTarget(inner);
    if (target) targets.add(target);
    return inner;
  });
  return [...targets];
}

function shortestThenAlphabetical(paths: string[]): string {
  const sorted = [...paths].sort((left, right) => {
    if (left.length !== right.length) return left.length - right.length;
    return left < right ? -1 : left > right ? 1 : 0;
  });
  return sorted[0] ?? "";
}

/** Resolves a link the Obsidian way: exact path first, then file name. */
export function resolveLink(target: string, paths: string[]): string | null {
  const wanted = linkTarget(target).toLowerCase();
  if (!wanted) return null;
  const exact = paths.filter((path) => path.toLowerCase() === wanted);
  if (exact.length > 0) return shortestThenAlphabetical(exact);
  const name = wanted.split("/").at(-1) ?? wanted;
  const byName = paths.filter((path) => {
    return (path.split("/").at(-1) ?? "").toLowerCase() === name;
  });
  if (byName.length === 0) return null;
  return shortestThenAlphabetical(byName);
}
