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
  return isThemeChoice(stored) ? stored : "system";
}

export function applyThemeChoice(
  choice: ThemeChoice,
  root: { dataset: DOMStringMap },
  storage: Pick<Storage, "setItem" | "removeItem">,
): void {
  if (choice === "system") {
    delete root.dataset.theme;
    storage.removeItem(THEME_STORAGE_KEY);
    return;
  }

  root.dataset.theme = choice;
  storage.setItem(THEME_STORAGE_KEY, choice);
}
