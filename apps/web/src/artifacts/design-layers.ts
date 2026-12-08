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

export type DropZone = "before" | "after" | "inside";

/**
 * Where on a row the pointer drops: its top or bottom edge puts the layer
 * beside it; the middle, inside it when it can hold elements.
 */
export function dropZone(
  y: number,
  row: { top: number; height: number },
  holds: boolean,
): DropZone {
  const at = (y - row.top) / row.height;
  if (!holds) return at < 0.5 ? "before" : "after";
  if (at < 0.25) return "before";
  return at > 0.75 ? "after" : "inside";
}

/** Whether a layer holds others, or is a frame that may. */
export function holdsLayers(layers: Layer[], layer: Layer): boolean {
  return (
    layerIcon(layer.tag) === "frame" ||
    layers.some((each) => each.parent === layer.id)
  );
}

function isWithin(layers: Layer[], id: number, ancestor: number): boolean {
  const parents = new Map(layers.map((layer) => [layer.id, layer.parent]));
  for (let up: number | null = id; up !== null; up = parents.get(up) ?? null) {
    if (up === ancestor) return true;
  }
  return false;
}

export type LayerDrop =
  | { parent: number; index: number }
  | "refused"
  | "unchanged";

/**
 * The `move` a dropped layer makes: its new parent (-1 for the body) and
 * its index among the other children there. A layer never goes inside
 * itself or one of its own.
 */
export function layerDrop(
  layers: Layer[],
  id: number,
  target: number,
  zone: DropZone,
): LayerDrop {
  const dragged = layers.find((layer) => layer.id === id);
  const over = layers.find((layer) => layer.id === target);
  if (!dragged || !over || isWithin(layers, target, id)) return "refused";
  const parent = zone === "inside" ? over.id : (over.parent ?? -1);
  const holder = parent === -1 ? null : parent;
  const others = layers.filter(
    (layer) => layer.parent === holder && layer.id !== id,
  );
  const at = others.findIndex((layer) => layer.id === target);
  const index =
    zone === "inside" ? others.length : zone === "before" ? at : at + 1;
  const siblings = layers.filter((layer) => layer.parent === holder);
  const now = siblings.findIndex((layer) => layer.id === id);
  return dragged.parent === holder && now === index
    ? "unchanged"
    : { parent, index };
}
