import type { DesktopErrorCode } from "@chagent/shared";

/** The channels behind `window.chagentDesktop` (D-196). */
export const bridgeChannels = {
  thisMac: "desktop:this-mac",
  link: "desktop:link",
  pick: "desktop:pick",
  drop: "desktop:drop",
  attach: "desktop:attach",
  forget: "desktop:forget",
  show: "desktop:show",
  changed: "desktop:changed",
} as const;

/** What a bridge call answers: errors cross as codes, never as stacks. */
export type BridgeResult =
  | { ok: true; value: unknown }
  | { ok: false; code: DesktopErrorCode };
