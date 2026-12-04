/** A rectangle on the 16-pixel grid: x, y, width, height. */
export type Box = readonly [number, number, number, number];

export type Shape = { fill: string; d: string; opacity?: number };

export function box(
  fill: string,
  boxes: readonly Box[],
  opacity?: number,
): Shape {
  const d = boxes.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join("");
  return { fill, d, ...(opacity === undefined ? {} : { opacity }) };
}

export function mirrored(boxes: readonly Box[]): Box[] {
  return [...boxes, ...boxes.map(([x, y, w, h]): Box => [16 - x - w, y, w, h])];
}
