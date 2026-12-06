/** The woven header of the mockups: accent tint under a pixel dither. */
export const wovenClass =
  "relative isolate overflow-hidden bg-accent-soft before:absolute before:inset-0 before:-z-10 before:bg-accent before:opacity-25 before:content-[''] before:[mask:var(--dither-25)_0_0/8px_8px]";

/** A group's title in a sidebar. */
export const sideHeadingClass =
  "px-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted";

/** A destination in a sidebar: framed in the accent when one is there. */
export const sideLinkClass =
  "flex min-w-0 items-center gap-2 rounded-sm border border-transparent px-2 py-2 text-sm font-semibold no-underline hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-[current=page]:border-accent aria-[current=page]:bg-accent-soft aria-[current=page]:text-ink";
