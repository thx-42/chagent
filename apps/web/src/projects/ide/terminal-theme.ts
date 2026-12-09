import type { ITerminalOptions } from "@xterm/xterm";

/**
 * The terminal's colours and font, taken from the mockup (Code-editeur). xterm draws on a
 * canvas, so it cannot read our CSS variables: like the Monaco theme, this file writes
 * the colours by hand (D-148).
 */
export const terminalTheme = {
  background: "#0a0a0c",
  foreground: "#d4d4d8",
  cursor: "#7b93ff",
  cursorAccent: "#0a0a0c",
  selectionBackground: "#7b93ff40",
} as const;

export const terminalOptions: ITerminalOptions = {
  fontFamily: '"Geist Mono Variable", ui-monospace, monospace',
  fontSize: 12.5,
  lineHeight: 18 / 12.5,
  cursorBlink: true,
  theme: terminalTheme,
};
