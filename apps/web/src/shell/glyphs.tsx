import { cn } from "../lib/cn.ts";

/** The mockup's 12-pixel glyphs (vision.html), for tabs and search results. */
const shapes = {
  room: "M4 1h1v3h3V1h1v3h2v1H9v2h2v1H9v3H8V8H5v3H4V8H1V7h3V5H1V4h3z M5 5v2h3V5z",
  messages: "M1 2h10v7H5l-3 2V9H1z M3 4v1h6V4z M3 6v1h4V6z",
  agents:
    "M1 1h2v1h1v2h4V2h1V1h2v5h1v3h-1v2H1V9H0V6h1z M3 6v2h2V6z M7 6v2h2V6z",
  settings:
    "M5 0h2v2h1v1h1V2h2v2h-1v1h2v2h-2v1h1v2H9V9H8v1H7v2H5v-2H4V9H3v1H1V8h1V7H0V5h2V4H1V2h2v1h1V2h1z M5 4v1H4v2h1v1h2V7h1V5H7V4z",
  search:
    "M3 1h4v1h1v1h1v4H8v1H7v1H3V8H2V7H1V3h1V2h1z M3 3v4h4V3z M8 8h1v1h1v1h1v1h-1v-1H9V9H8z",
  workspace: "M1 5h1V4h1V3h1V2h1V1h2v1h1v1h1v1h1v1h1v6H7V8H5v3H1z",
  library: "M1 2h4v1h2V2h4v8H7v1H5v-1H1z M2 3v6h3v1h1V4H5V3z M7 4v5h3V3H7z",
} as const;

export type GlyphName = keyof typeof shapes;

export function Glyph({
  name,
  className,
}: {
  name: GlyphName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={cn("size-4 flex-none fill-current", className)}
    >
      <path fillRule="evenodd" d={shapes[name]} />
    </svg>
  );
}
