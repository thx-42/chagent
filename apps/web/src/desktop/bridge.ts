import type { FelisDesktop } from "@felis/shared";

declare global {
  interface Window {
    /** Set by the Mac app's window only; absent everywhere else. */
    felisDesktop?: FelisDesktop;
  }
}

/** The Mac app's bridge, or undefined in a browser. */
export function desktopBridge(): FelisDesktop | undefined {
  if (typeof window === "undefined") return undefined;
  return window.felisDesktop;
}

/** A folder name as a valid project name: lowercase, ASCII, 60 characters at most. */
export function projectNameOf(folderName: string): string {
  const ascii = folderName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const name = ascii.slice(0, 60).replace(/-+$/, "");
  return name === "" ? "dossier" : name;
}
