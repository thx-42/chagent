export type ThemeChoice = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "chagent.theme";

const CHOICES: readonly ThemeChoice[] = ["light", "dark", "system"];

function isThemeChoice(value: string | null): value is ThemeChoice {
  return value !== null && (CHOICES as readonly string[]).includes(value);
}

export function readThemeChoice(
  storage: Pick<Storage, "getItem">,
): ThemeChoice {
  const stored = storage.getItem(THEME_STORAGE_KEY);
  return isThemeChoice(stored) ? stored : "dark";
}

export function applyThemeChoice(
  choice: ThemeChoice,
  root: { dataset: DOMStringMap },
  storage: Pick<Storage, "setItem">,
): void {
  storage.setItem(THEME_STORAGE_KEY, choice);
  // Dark by default (D-144): "system" is remembered, and only then follows the device.
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
}
