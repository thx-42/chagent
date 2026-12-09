import { z } from "zod";

/** The languages chagent speaks. The first one is the reference catalog. */
export const locales = ["fr", "en", "es", "de", "ja", "zh"] as const;

export const localeSchema = z.enum(locales);
export type Locale = z.infer<typeof localeSchema>;

export const defaultLocale: Locale = "fr";

/** Each language named in itself, as a language picker shows it. */
export const localeNames: Record<Locale, string> = {
  fr: "Français",
  en: "English",
  es: "Español",
  de: "Deutsch",
  ja: "日本語",
  zh: "中文",
};

/** A flag for each language, to spot it at a glance in a picker. */
export const localeFlags: Record<Locale, string> = {
  fr: "🇫🇷",
  en: "🇬🇧",
  es: "🇪🇸",
  de: "🇩🇪",
  ja: "🇯🇵",
  zh: "🇨🇳",
};

/** A supported locale from a tag such as `en-GB`, or the default one. */
export function toLocale(tag: string | null | undefined): Locale {
  const language = tag?.toLowerCase().split(/[-_]/)[0];
  return localeSchema.catch(defaultLocale).parse(language);
}

type Catalog = { readonly [key: string]: string | Catalog };

function flatten(catalog: Catalog, prefix = ""): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") entries.set(path, value);
    else for (const entry of flatten(value, path)) entries.set(...entry);
  }
  return entries;
}

const placeholder = /\{\{\s*([\w.]+)[^}]*\}\}/g;

function placeholders(text: string): string {
  return [...text.matchAll(placeholder)]
    .map((match) => match[1])
    .sort()
    .join(",");
}

/** Plural forms differ between languages: `count_one` and `count_other` stand for `count`. */
function base(key: string): string {
  return key.replace(/_(zero|one|two|few|many|other)$/, "");
}

/**
 * What a translation lacks or adds compared with the reference catalog:
 * missing keys, unknown keys, and texts whose `{{placeholders}}` differ.
 */
export function catalogDifferences(
  reference: Catalog,
  translation: Catalog,
): string[] {
  const expected = flatten(reference);
  const actual = flatten(translation);
  const bases = (keys: Iterable<string>) => new Set([...keys].map(base));
  const expectedBases = bases(expected.keys());
  const actualBases = bases(actual.keys());
  const problems: string[] = [];
  for (const key of expectedBases) {
    if (!actualBases.has(key)) problems.push(`missing: ${key}`);
  }
  for (const key of actualBases) {
    if (!expectedBases.has(key)) problems.push(`unknown: ${key}`);
  }
  for (const [key, text] of expected) {
    const other = actual.get(key);
    if (other !== undefined && placeholders(other) !== placeholders(text)) {
      problems.push(`placeholders differ: ${key}`);
    }
  }
  return problems;
}
