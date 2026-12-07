import type { iconPaths } from "./design-icons.tsx";
import type { Layer } from "./design-queries.ts";

export type LayerRow = { layer: Layer; depth: number };

/** The layers as indented rows: one step per parent above, in document order. */
export function layerRows(layers: Layer[]): LayerRow[] {
  const depths = new Map<number, number>();
  return layers.map((layer) => {
    const depth =
      layer.parent === null ? 0 : (depths.get(layer.parent) ?? 0) + 1;
    depths.set(layer.id, depth);
    return { layer, depth };
  });
}

/** How many elements an element holds (the body, as -1, holds the top ones). */
export function childCount(layers: Layer[], parent: number): number {
  const holder = parent === -1 ? null : parent;
  return layers.filter((layer) => layer.parent === holder).length;
}

const textTags = /^(h[1-6]|p|span|a|label|li|strong|em|small|b|i)$/;
const frameTags =
  /^(section|main|header|footer|nav|aside|article|ul|ol|form|div)$/;

/** The icon of a layer, from its tag. */
export function layerIcon(tag: string): keyof typeof iconPaths {
  if (textTags.test(tag)) return "text";
  if (frameTags.test(tag)) return "frame";
  return "rectangle";
}
