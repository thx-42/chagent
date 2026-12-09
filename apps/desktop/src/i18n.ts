import { type Locale, toLocale } from "@chagent/shared";
import i18next from "i18next";
import en from "./locales/en/desktop.json" with { type: "json" };
import fr from "./locales/fr/desktop.json" with { type: "json" };

export const resources = { fr: { desktop: fr }, en: { desktop: en } } as const;

/** One i18next for the main process or a window, in the Mac's language. */
export async function setUpI18n(tag: string): Promise<Locale> {
  const locale = toLocale(tag);
  await i18next.init({
    lng: locale,
    fallbackLng: "fr",
    ns: ["desktop"],
    defaultNS: "desktop",
    resources,
    interpolation: { escapeValue: false },
  });
  return locale;
}

export const t = i18next.t.bind(i18next);
