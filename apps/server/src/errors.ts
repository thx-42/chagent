import { defaultLocale, type Locale } from "@chagent/shared";
import { type TextKey, type TextParams, translate } from "./i18n/i18n.ts";

/**
 * A known failure: a stable `code` for clients, and a message kept as a
 * translation key so each caller reads it in its own language.
 */
export class AppError extends Error {
  readonly code: string;
  readonly key: TextKey;
  readonly params: TextParams;

  constructor(
    code: string,
    key: TextKey,
    options?: ErrorOptions & { params?: TextParams },
  ) {
    const params = options?.params ?? {};
    // The default-locale text, for logs and stack traces.
    super(translate(defaultLocale, key, params), options);
    this.name = "AppError";
    this.code = code;
    this.key = key;
    this.params = params;
  }

  /** The message in the reader's language. */
  messageIn(locale: Locale): string {
    return translate(locale, this.key, this.params);
  }
}
