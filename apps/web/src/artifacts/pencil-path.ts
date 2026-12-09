import type { DesignToken } from "@chagent/shared";

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
/** A pencil line as the server's `insert` takes it (D-135). */
export type Drawing = Box & { d: string; stroke: string; width: number };
export type PencilStyle = { stroke: string; width: number };

/** Without a token, the line takes the text colour of the board. */
const fallback: PencilStyle = { stroke: "currentColor", width: 3 };

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * A smooth path through the points: each point a control, each midpoint
 * between two points an end, so the line curves without corners.
 */
export function smoothPath(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  const at = (point: Point) => `${round(point.x)} ${round(point.y)}`;
  if (rest.length < 2) {
    return [`M ${at(first)}`, ...rest.map((point) => `L ${at(point)}`)].join(
      " ",
    );
  }
  const parts = [`M ${at(first)}`];
  for (let index = 0; index < rest.length - 1; index++) {
    const point = rest[index] as Point;
    const next = rest[index + 1] as Point;
    const middle = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
    parts.push(`Q ${at(point)} ${at(middle)}`);
  }
  parts.push(`L ${at(rest[rest.length - 1] as Point)}`);
  return parts.join(" ");
}

/** The box around the points, widened by `pad` on each side. */
export function boundsOf(points: Point[], pad = 0): Box {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return {
    x: round(x),
    y: round(y),
    w: round(Math.max(...xs) + pad - x),
    h: round(Math.max(...ys) + pad - y),
  };
}

/** The line drawn, in its own box; none for a mere click. */
export function drawingOf(
  points: Point[],
  style: PencilStyle,
): Drawing | undefined {
  const moved = points.some(
    (point) => point.x !== points[0]?.x || point.y !== points[0]?.y,
  );
  if (!moved) return undefined;
  const box = boundsOf(points, style.width / 2);
  const inside = points.map((point) => ({
    x: point.x - box.x,
    y: point.y - box.y,
  }));
  return { ...box, d: smoothPath(inside), ...style };
}

/**
 * The design's own ink: its accent (or first colour) token and a stroke
 * width token if it has them, otherwise the board's text colour.
 */
export function pencilStyle(tokens: DesignToken[]): PencilStyle {
  const colours = tokens.filter((token) => token.type === "color");
  const colour =
    colours.find((token) => /accent|primary/i.test(token.name)) ?? colours[0];
  const stroke = tokens.find(
    (token) =>
      token.type === "length" && /stroke|line|border/i.test(token.name),
  );
  const width = Number.parseFloat(stroke?.value ?? "");
  return {
    stroke: colour ? `var(${colour.name})` : fallback.stroke,
    width: width >= 0.5 && width <= 64 ? width : fallback.width,
  };
}
