import { defaultLocale, type Locale, locales } from "@chagent/shared";
import i18next, { type ParseKeys, type TFunction } from "i18next";
import { type Namespace, namespaces, resources } from "./resources.ts";

const i18n = i18next.createInstance();

void i18n.init({
  resources,
  ns: namespaces,
  defaultNS: "common",
  supportedLngs: [...locales],
  fallbackLng: defaultLocale,
  lng: defaultLocale,
  initAsync: false,
  // Texts go to JSON, the chat (rendered by React) or a model, never raw HTML.
  interpolation: { escapeValue: false },
});

/** Any server text, written `namespace:key`. */
export type TextKey = ParseKeys<Namespace[]>;

/** Values put into a text's `{{placeholders}}`; `count` picks the plural form. */
export type TextParams = Record<string, string | number>;

/** A translate function bound to one locale. */
export function translator(locale: Locale): TFunction<Namespace[]> {
  return i18n.getFixedT(locale, namespaces);
}

/** One text in one locale. */
export function translate(
  locale: Locale,
  key: TextKey,
  params?: TextParams,
): string {
  return translator(locale)(key, params ?? {});
}

/** Builds a value once per locale, such as tool descriptions for a model. */
export function perLocale<T>(build: (locale: Locale) => T): Record<Locale, T> {
  const entries = locales.map((locale): [Locale, T] => [locale, build(locale)]);
  return Object.fromEntries(entries) as Record<Locale, T>;
}
