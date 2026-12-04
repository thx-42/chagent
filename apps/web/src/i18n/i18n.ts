import { defaultLocale, type Locale, locales, toLocale } from "@chagent/shared";
import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { namespaces, resources } from "./resources.ts";

const storageKey = "chagent.locale";

/** The front's single i18next instance; components use `useTranslation`. */
export const i18n = i18next.createInstance();

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    ns: namespaces,
    defaultNS: "common",
    supportedLngs: [...locales],
    fallbackLng: defaultLocale,
    load: "languageOnly",
    nonExplicitSupportedLngs: true,
    initAsync: false,
    // React already escapes what it renders.
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: storageKey,
      caches: ["localStorage"],
    },
  });

function syncDocument(language: string): void {
  if (typeof document !== "undefined") {
    document.documentElement.lang = toLocale(language);
  }
}
syncDocument(i18n.language);
i18n.on("languageChanged", syncDocument);

/** The language the interface is shown in, for `Intl` and the API. */
export function currentLocale(): Locale {
  return toLocale(i18n.resolvedLanguage ?? i18n.language);
}

/** Switches the interface language and remembers the choice. */
export async function setLocale(locale: Locale): Promise<void> {
  await i18n.changeLanguage(locale);
}
