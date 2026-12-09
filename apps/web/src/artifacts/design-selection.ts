import type { Picked } from "./design-bridge.ts";

/**
 * The selection after a pick. A plain pick replaces it; with Shift the
 * element joins it, or leaves it when it was in. A selection stays on one
 * board: Shift on another board starts over there.
 */
export function nextSelection(
  current: Picked[],
  picked: Picked | undefined,
  add: boolean,
): Picked[] {
  if (!picked) return add ? current : [];
  if (!add) return [picked];
  if (current.some((each) => each.board !== picked.board)) return [picked];
  const kept = current.filter((each) => each.id !== picked.id);
  return kept.length === current.length ? [...current, picked] : kept;
}

/** The value all the picked elements share, or undefined when it differs. */
export function commonValue(
  picks: Picked[],
  property: string,
): string | undefined {
  const values = new Set(picks.map((each) => each.look[property] ?? ""));
  return values.size === 1 ? [...values][0] : undefined;
}

export type Box = { x: number; y: number; w: number; h: number };

/** A box of a board's pixels on screen, from where its frame is drawn. */
export function onScreen(
  box: Box,
  frame: { left: number; top: number; width: number },
  boardWidth: number,
): Box {
  const scale = frame.width / boardWidth;
  return {
    x: frame.left + box.x * scale,
    y: frame.top + box.y * scale,
    w: box.w * scale,
    h: box.h * scale,
  };
}

export type Placement = {
  left: number;
  top: number;
  /** Where the bubble's tip points, from its left edge. */
  tip: number;
  below: boolean;
};

/**
 * Where a bubble of the given size opens for a box, in a view: under it
 * when it fits, else over it, always kept inside the view.
 */
export function placeBubble(
  box: Box,
  view: { w: number; h: number },
  size: { w: number; h: number },
  gap = 10,
  margin = 12,
): Placement {
  const clamp = (value: number, low: number, high: number) =>
    Math.min(Math.max(value, low), Math.max(low, high));
  const left = clamp(box.x, margin, view.w - size.w - margin);
  const under = box.y + box.h + gap;
  const below = under + size.h <= view.h - margin || box.y - gap < size.h;
  const top = clamp(
    below ? under : box.y - gap - size.h,
    margin,
    view.h - size.h - margin,
  );
  const tip = clamp(box.x + Math.min(box.w / 2, 24) - left, 14, size.w - 14);
  return { left, top, tip, below };
}
