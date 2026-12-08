import type { SafeChoice, SafeChoices } from "@chagent/shared";

/** What the key is for: a Git remote, an SSH machine, or any variable. */
export type KeyUse = "git" | "ssh" | "any";

/** Git takes a login or a token (D-155), SSH a private key; a variable anything. */
export function usableFor(use: KeyUse, item: SafeChoice): boolean {
  if (use === "any") return true;
  if (use === "ssh") return item.kind === "secret" && item.genre === "ssh";
  return (
    item.kind === "login" || (item.kind === "secret" && item.genre === "token")
  );
}

export type ChoiceGroup = {
  safe: SafeChoices["safes"][number];
  items: SafeChoice[];
};

/** The usable items under their vault, in the vaults' order; empty ones left out. */
export function choiceGroups(choices: SafeChoices, use: KeyUse): ChoiceGroup[] {
  return choices.safes.flatMap((safe) => {
    const items = choices.items.filter(
      (item) => item.safeId === safe.id && usableFor(use, item),
    );
    return items.length === 0 ? [] : [{ safe, items }];
  });
}

export function vaultRef(name: string): string {
  return `{{vault:${name}}}`;
}

/** The item a `{{vault:name}}` reference names; null for anything else. */
export function refName(ref: string): string | null {
  return /^\{\{vault:([a-z0-9][a-z0-9_-]*)\}\}$/.exec(ref.trim())?.[1] ?? null;
}
