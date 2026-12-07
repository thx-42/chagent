import type { DesignToken, Tweak } from "@chagent/shared";

/**
 * What a setting shows now, in the words it is written with: a colour or an
 * option as is, a range as a bare number, a toggle as "on" or "off".
 */
export function tweakRead(
  tweak: Tweak,
  values: Record<string, string>,
): string {
  const raw = (values[tweak.var] ?? "").trim();
  switch (tweak.type) {
    case "range": {
      const number = Number.parseFloat(raw);
      return String(Number.isFinite(number) ? number : tweak.min);
    }
    case "toggle":
      return raw === tweak.on ? "on" : "off";
    default:
      return raw;
  }
}

/** The tokens by kind, in the order the panel lists them. */
export function tokenGroups(tokens: DesignToken[]) {
  const kinds = ["color", "length", "number", "font"] as const;
  return kinds
    .map((type) => ({
      type,
      tokens: tokens.filter((token) => token.type === type),
    }))
    .filter((group) => group.tokens.length > 0);
}

/** The colour tokens, to offer before a free colour. */
export function colorTokens(tokens: DesignToken[]): DesignToken[] {
  return tokens.filter((token) => token.type === "color");
}

/** A token as a value a style takes. */
export function tokenReference(token: DesignToken): string {
  return `var(${token.name})`;
}

export const isHex = (value: string) => /^#[0-9A-F]{6}$/i.test(value);
