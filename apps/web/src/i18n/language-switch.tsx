import {
  type Locale,
  localeFlags,
  localeNames,
  locales,
  toLocale,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { currentLocale, setLocale } from "./i18n.ts";

/**
 * Picks the interface language: a flag and the language's own name, one tap away.
 * A native select keeps it keyboard- and screen-reader-friendly however many languages exist.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation("common");
  const [locale, setChoice] = useState<Locale>(currentLocale);

  function choose(value: string) {
    const next = toLocale(value);
    setChoice(next);
    void setLocale(next);
  }

  return (
    <select
      aria-label={t("language")}
      value={locale}
      onChange={(event) => choose(event.target.value)}
      className={cn("input w-auto cursor-pointer py-1 pr-8 text-sm", className)}
    >
      {locales.map((option) => (
        <option key={option} value={option} lang={option}>
          {localeFlags[option]} {localeNames[option]}
        </option>
      ))}
    </select>
  );
}
