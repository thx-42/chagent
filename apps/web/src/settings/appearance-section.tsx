import { type Locale, localeNames, locales } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale, setLocale } from "../i18n/i18n.ts";
import { cn } from "../lib/cn.ts";
import {
  applyThemeChoice,
  readThemeChoice,
  type ThemeChoice,
} from "../theme/theme.ts";
import { Section } from "./section.tsx";

const themes: readonly ThemeChoice[] = ["system", "light", "dark"];

function LanguagePicker() {
  const { t } = useTranslation("settings");
  const [locale, setChoice] = useState<Locale>(currentLocale);

  function choose(next: Locale) {
    setChoice(next);
    void setLocale(next);
  }

  return (
    <div className="card flex min-h-14 items-center gap-3 p-1.5 pl-4">
      <h3 className="flex-1 font-medium">{t("appearance.language")}</h3>
      <div className="seg">
        {locales.map((option) => (
          <button
            key={option}
            type="button"
            lang={option}
            className={cn(locale === option && "on")}
            aria-pressed={locale === option}
            onClick={() => choose(option)}
          >
            {localeNames[option]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A miniature of the screen in a theme: the tokens are read inside its own data-theme. */
function Mini({ theme }: { theme: "light" | "dark" }) {
  return (
    <span
      data-theme={theme}
      className="flex h-full flex-1 gap-2 bg-bg p-2.5"
      aria-hidden="true"
    >
      <span className="h-full w-5 rounded-xs bg-raised" />
      <span className="flex flex-1 flex-col gap-1.5">
        <span className="h-2 w-3/5 rounded-[4px] bg-ink opacity-80" />
        <span className="h-2 w-2/5 rounded-[4px] bg-ink opacity-35" />
        <span className="mt-2 h-5 rounded-xs bg-raised" />
      </span>
    </span>
  );
}

function ThemeTile({
  option,
  selected,
  onChoose,
}: {
  option: ThemeChoice;
  selected: boolean;
  onChoose: () => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onChoose}
      className="flex flex-col gap-2 text-ink"
    >
      <span
        className={cn(
          "flex h-24 w-full overflow-hidden rounded-md border-2",
          selected ? "border-accent" : "border-line-2",
        )}
      >
        {option === "system" ? (
          <>
            <Mini theme="dark" />
            <Mini theme="light" />
          </>
        ) : (
          <Mini theme={option} />
        )}
      </span>
      <span className={cn("text-center font-medium", !selected && "t2")}>
        {t(`appearance.theme.${option}`)}
      </span>
    </button>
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
    <div className="flex flex-col gap-7">
      <h2 className="h1 px-1">{t("sections.preferences")}</h2>
      <Section title={t("appearance.title")}>
        <div className="grid grid-cols-3 gap-3.5">
          {themes.map((option) => (
            <ThemeTile
              key={option}
              option={option}
              selected={choice === option}
              onChoose={() => choose(option)}
            />
          ))}
        </div>
        <LanguagePicker />
      </Section>
    </div>
  );
}
