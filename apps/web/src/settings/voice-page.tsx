import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { desktopBridge } from "../desktop/bridge.ts";
import { currentLocale } from "../i18n/i18n.ts";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import {
  loadReadAloud,
  macVoices,
  type ReadAloudSettings,
  readAloudRates,
  saveReadAloud,
  speak,
  whenVoicesReady,
} from "../voice/read-aloud.ts";
import { Section } from "./section.tsx";
import { DictationCard } from "./voice-dictation.tsx";

type Update = (patch: Partial<ReadAloudSettings>) => void;

function rateLabel(rate: number): string {
  return new Intl.NumberFormat(currentLocale(), {
    maximumFractionDigits: 2,
  }).format(rate);
}

/** The Mac's voices for the interface's language, once macOS has listed them. */
function useMacVoices(language: string): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    let live = true;
    void whenVoicesReady().then(() => {
      if (live) setVoices(macVoices(language));
    });
    return () => {
      live = false;
    };
  }, [language]);
  return voices;
}

function VoicePicker({
  settings,
  voices,
  update,
}: {
  settings: ReadAloudSettings;
  voices: SpeechSynthesisVoice[];
  update: Update;
}) {
  const { t } = useTranslation("settings");
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{t("voice.listen.voiceLabel")}</span>
      <select
        className="input"
        value={settings.voiceURI ?? ""}
        onChange={(event) =>
          update({
            voiceURI: event.target.value === "" ? null : event.target.value,
          })
        }
      >
        <option value="">{t("voice.listen.systemVoice")}</option>
        {voices.map((voice) => (
          <option key={voice.voiceURI} value={voice.voiceURI}>
            {voice.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ReadingOptions({
  settings,
  update,
}: {
  settings: ReadAloudSettings;
  update: Update;
}) {
  const { t } = useTranslation("settings");
  return (
    <div className="flex flex-col border-line border-t">
      <label className="flex items-center gap-3 py-3 text-sm">
        <span className="flex-1">{t("voice.listen.auto")}</span>
        <input
          type="checkbox"
          role="switch"
          aria-label={t("voice.listen.auto")}
          aria-checked={settings.auto}
          className="peer sr-only"
          checked={settings.auto}
          onChange={(event) => update({ auto: event.target.checked })}
        />
        <span
          aria-hidden="true"
          className={cn(
            "switch peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
            settings.auto && "on",
          )}
        />
      </label>
      <div className="flex items-center gap-3 py-3 text-sm">
        <span className="flex-1">{t("voice.listen.speed")}</span>
        <div className="seg">
          {readAloudRates.map((rate) => (
            <button
              key={rate}
              type="button"
              aria-pressed={settings.rate === rate}
              className={cn(settings.rate === rate && "on")}
              onClick={() => update({ rate })}
            >
              {rateLabel(rate)}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The Mac voices, the sample, and the reading preferences (D-197). */
function ListenCard() {
  const { t, i18n } = useTranslation("settings");
  const [settings, setSettings] = useState<ReadAloudSettings>(loadReadAloud);
  const voices = useMacVoices(i18n.language);
  const update: Update = (patch) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      saveReadAloud(next);
      return next;
    });
  };
  return (
    <Section title={t("voice.listen.title")}>
      <div className="card flex flex-col gap-3 px-[22px] py-5">
        <VoicePicker settings={settings} voices={voices} update={update} />
        <div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => speak(t("voice.listen.sampleText"), settings)}
          >
            {t("voice.listen.sample")}
          </Button>
        </div>
        <ReadingOptions settings={settings} update={update} />
        <p className="t3 text-sm">{t("voice.listen.voicesHelp")}</p>
      </div>
    </Section>
  );
}

/** Settings › Voice, in the Mac app only: dictation and reading aloud. */
export function VoicePage() {
  const { t } = useTranslation("settings");
  const bridge = desktopBridge();
  if (bridge === undefined) return null;
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-1">
        <h2 className="h1">{t("sections.voice")}</h2>
      </div>
      <DictationCard bridge={bridge} />
      <ListenCard />
      <p className="t3 flex items-center gap-2 text-xs">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-3.5 flex-none"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        {t("voice.privacy")}
      </p>
    </div>
  );
}
