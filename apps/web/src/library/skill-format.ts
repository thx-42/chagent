import { currentLocale } from "../i18n/i18n.ts";

/** A local date and time, in the interface's language. */
export function dateLabel(
  value: number,
  language: string = currentLocale(),
): string {
  return new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
