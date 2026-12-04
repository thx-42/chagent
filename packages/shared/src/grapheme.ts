const segmenter = new Intl.Segmenter();

/** What a reader counts as characters: a flag or a family emoji is one. */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

// Long enough for any emoji sequence, too short for stacked combining marks.
const maxIconUnits = 16;

/** An icon is a single visible character. */
export function isSingleIcon(text: string): boolean {
  return text.length <= maxIconUnits && graphemes(text).length === 1;
}
