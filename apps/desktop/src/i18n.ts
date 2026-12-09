import { type Locale, toLocale } from "@chagent/shared";
import i18next from "i18next";
import de from "./locales/de/desktop.json" with { type: "json" };
import en from "./locales/en/desktop.json" with { type: "json" };
import es from "./locales/es/desktop.json" with { type: "json" };
import fr from "./locales/fr/desktop.json" with { type: "json" };
import ja from "./locales/ja/desktop.json" with { type: "json" };
import zh from "./locales/zh/desktop.json" with { type: "json" };

export const resources = {
  fr: { desktop: fr },
  en: { desktop: en },
  es: { desktop: es },
  de: { desktop: de },
  ja: { desktop: ja },
  zh: { desktop: zh },
} as const;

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
