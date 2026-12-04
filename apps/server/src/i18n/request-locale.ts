import { defaultLocale, type Locale, locales, toLocale } from "@chagent/shared";
import type { Context, MiddlewareHandler } from "hono";
import { languageDetector } from "hono/language";

/** Reads the asker's language from `Accept-Language` (the front sends its own). */
export const detectLocale: MiddlewareHandler = languageDetector({
  supportedLanguages: [...locales],
  fallbackLanguage: defaultLocale,
  order: ["header"],
  caches: false,
});

/** The language to answer this request in. */
export function requestLocale(context: Context): Locale {
  return toLocale(context.get("language"));
}
