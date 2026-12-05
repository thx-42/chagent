/** Apple keyboards use ⌘ where the others use Ctrl. */
export function isApple(userAgent = navigator.userAgent): boolean {
  return /Mac|iPhone|iPad/.test(userAgent);
}

/** "⌘K" on a Mac, "Ctrl K" elsewhere. */
export function shortcutLabel(key: string, apple = isApple()): string {
  return apple ? `⌘${key}` : `Ctrl ${key}`;
}

/** The command key of this system is held: ⌘ on a Mac, Ctrl elsewhere. */
export function commandHeld(
  event: { metaKey: boolean; ctrlKey: boolean },
  apple = isApple(),
): boolean {
  return apple ? event.metaKey : event.ctrlKey;
}
