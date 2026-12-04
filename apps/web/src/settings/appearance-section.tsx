import { type Locale, localeNames, locales } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale, setLocale } from "../i18n/i18n.ts";
import {
  applyThemeChoice,
  readThemeChoice,
  type ThemeChoice,
} from "../theme/theme.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";

const themes: readonly ThemeChoice[] = ["system", "light", "dark"];

function LanguagePicker() {
  const { t } = useTranslation("settings");
  const [locale, setChoice] = useState<Locale>(currentLocale);

  function choose(next: Locale) {
    setChoice(next);
    void setLocale(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("appearance.language")}</h3>
      <div className="flex flex-wrap gap-2">
        {locales.map((option) => (
          <Button
            key={option}
            lang={option}
            variant={locale === option ? "primary" : "secondary"}
            aria-pressed={locale === option}
            onClick={() => choose(option)}
          >
            {localeNames[option]}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function AppearanceSection() {
  const { t } = useTranslation("settings");
  const [choice, setChoice] = useState<ThemeChoice>(() =>
    readThemeChoice(localStorage),
  );

  function choose(next: ThemeChoice) {
    setChoice(next);
    applyThemeChoice(next, document.documentElement, localStorage);
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{t("appearance.title")}</CardTitle>
      <div className="flex flex-wrap gap-2">
        {themes.map((option) => (
          <Button
            key={option}
            variant={choice === option ? "primary" : "secondary"}
            aria-pressed={choice === option}
            onClick={() => choose(option)}
          >
            {t(`appearance.theme.${option}`)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted">{t("appearance.themeHint")}</p>
      <LanguagePicker />
    </Card>
  );
}
