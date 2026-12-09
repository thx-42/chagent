/** What the menus and the tray can do. */
export type Actions = {
  open(): void;
  go(path: string): void;
  switchInstance(): void;
  signOut(): void;
};
