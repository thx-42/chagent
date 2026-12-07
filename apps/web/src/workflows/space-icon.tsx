/** Pixel icons, 12×12, as in the mockup. */
const icons = {
  tasks: "M1 2h10v8H1z M2 3v6h2V3z M5 3v6h2V3z M8 3v6h2V3z",
  library: "M1 2h4v1h2V2h4v8H7v1H5v-1H1z M2 3v6h3v1h1V4H5V3z M7 4v5h3V3H7z",
  agenda: "M1 2h10v9H1z M2 4v6h8V4z M3 0h1v3H3z M8 0h1v3H8z M3 5h2v2H3z",
  workflows: "M3 1h6v3H3z M5 4h2v1H5z M3 5h6v2H3z M5 7h2v1H5z M3 8h6v3H3z",
  agentTalks: "M1 2h6v4H3l-2 2z M5 7h6v4l-2-2H5z",
  safe: "M1 1h10v10H1z M2 2v8h8V2z M5 4h2v1h1v2H7v1H5V7H4V5h1z",
  artifacts: "M1 1h10v10H1z M2 3v7h8V3z M3 4h4v1H3z M3 6h6v1H3z M3 8h5v1H3z",
  org: "M5 1h2v3H5z M5 4h2v2H5z M1 6h10v1H1z M1 7h2v2H1z M9 7h2v2H9z M5 7h2v2H5z M0 9h4v2H0z M4 9h4v2H4z M8 9h4v2H8z",
} as const;

export type SpaceKey = keyof typeof icons;

export function SpaceIcon({ space }: { space: SpaceKey }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="size-4 flex-none fill-current"
    >
      <path fillRule="evenodd" d={icons[space]} />
    </svg>
  );
}
