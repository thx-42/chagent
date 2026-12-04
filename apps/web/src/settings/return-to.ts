/** Where closing the settings goes back to: the last page outside them. */
const key = "chagent.settings.return";

export function rememberPage(href: string): void {
  sessionStorage.setItem(key, href);
}

export function pageBeforeSettings(): string {
  return sessionStorage.getItem(key) ?? "/";
}
