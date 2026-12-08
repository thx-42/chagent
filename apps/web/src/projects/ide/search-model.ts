import type { ProjectSearchMatch } from "@chagent/shared";

export type SearchGroup<T = ProjectSearchMatch> = {
  path: string;
  name: string;
  dir: string;
  matches: T[];
};

export type Piece = { text: string; hit: boolean };

/** The matches (or problems) grouped by file, in the order the files first appear. */
export function groupMatches<T extends { path: string }>(
  matches: readonly T[],
): SearchGroup<T>[] {
  const groups = new Map<string, SearchGroup<T>>();
  for (const match of matches) {
    let group = groups.get(match.path);
    if (group === undefined) {
      const cut = match.path.lastIndexOf("/");
      group = {
        path: match.path,
        name: match.path.slice(cut + 1),
        dir: cut < 0 ? "" : match.path.slice(0, cut),
        matches: [],
      };
      groups.set(match.path, group);
    }
    group.matches.push(match);
  }
  return [...groups.values()];
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A line cut into the parts that match the query and the parts that do not. */
export function highlight(
  text: string,
  query: string,
  options: { caseSensitive: boolean; regex: boolean },
): Piece[] {
  let pattern: RegExp;
  try {
    pattern = new RegExp(
      options.regex ? query : escapeRegex(query),
      options.caseSensitive ? "g" : "gi",
    );
  } catch {
    return [{ text, hit: false }];
  }
  const pieces: Piece[] = [];
  let last = 0;
  for (const found of text.matchAll(pattern)) {
    if (found[0] === "") continue;
    if (found.index > last) {
      pieces.push({ text: text.slice(last, found.index), hit: false });
    }
    pieces.push({ text: found[0], hit: true });
    last = found.index + found[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last), hit: false });
  return pieces.length === 0 ? [{ text, hit: false }] : pieces;
}
