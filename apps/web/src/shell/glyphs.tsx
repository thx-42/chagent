import { cn } from "../lib/cn.ts";

/** Line icons for tabs and search results, 24×24 at 1.7 (D-147). */
const shapes = {
  room: "M9.5 4l-2 16M16.5 4l-2 16M4.5 9h16M3.5 15h16",
  messages:
    "M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z",
  agents:
    "M5 10V4.5l3.5 3h7L19 4.5V10M5 10a7 7 0 0 0 14 0M9.5 12.5h.01M14.5 12.5h.01",
  settings:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8",
  search: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5",
  workspace: "M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z",
  library: "M5 4.5h4v15H5zM10.5 4.5h4v15h-4zM16 5.5l3.5-.8 2.5 14.6-3.5.8z",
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
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("size-4 flex-none", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
