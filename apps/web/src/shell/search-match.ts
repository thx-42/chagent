/**
 * Lowercase without diacritics, one output char per input char (so indexes line up):
 * each char -> char.normalize("NFD")[0].toLowerCase().
 */
export function fold(text: string): string {
  let folded = "";
  for (const char of text) {
    folded += (char.normalize("NFD")[0] ?? "").toLowerCase();
  }
  return folded;
}

function queryWords(query: string): string[] {
  return fold(query)
    .split(/\s+/)
    .filter((word) => word !== "");
}

/**
 * cmdk-style score in [0, 1]: 0 when some word of the query is missing from the
 * crumbs and keywords. Otherwise 1 when the last crumb starts with the first
 * word, 0.75 when it contains it, 0.5 otherwise. An empty query scores 1.
 */
export function matchScore(
  crumbs: readonly string[],
  keywords: readonly string[],
  query: string,
): number {
  const words = queryWords(query);
  if (words.length === 0) return 1;

  const haystack = fold(`${crumbs.join(" ")} ${keywords.join(" ")}`);
  if (words.some((word) => !haystack.includes(word))) return 0;

  const lastCrumb = crumbs[crumbs.length - 1] ?? "";
  const foldedLast = fold(lastCrumb);
  const last = foldedLast.startsWith("# ") ? foldedLast.slice(2) : foldedLast;

  const first = words[0] ?? "";
  if (last.startsWith(first)) return 1;
  if (last.includes(first)) return 0.75;
  return 0.5;
}

/**
 * Where to underline the query in one crumb: sorted, merged [start, end) ranges
 * of the first occurrence of each query word in fold(text).
 */
export function highlightRanges(
  text: string,
  query: string,
): Array<[number, number]> {
  const folded = fold(text);
  const ranges: Array<[number, number]> = [];
  for (const word of queryWords(query)) {
    const start = folded.indexOf(word);
    if (start !== -1) ranges.push([start, start + word.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous !== undefined && range[0] <= previous[1]) {
      previous[1] = Math.max(previous[1], range[1]);
    } else {
      merged.push([range[0], range[1]]);
    }
  }
  return merged;
}
