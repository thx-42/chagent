import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { desktopBridge } from "../desktop/bridge.ts";
import { loadReadAloud, plainText, speak, stopSpeaking } from "./read-aloud.ts";

/** The speaker on a reply, in the Mac app only: reads it, or stops (D-197). */
export function SpeakButton({
  markdown,
  className,
}: {
  markdown: string;
  className: string;
}) {
  const { t } = useTranslation("chat");
  const [reading, setReading] = useState(false);
  useEffect(() => () => (reading ? stopSpeaking() : undefined), [reading]);
  if (desktopBridge() === undefined || markdown.trim() === "") return null;
  const label = reading ? t("readAloud.stop") : t("readAloud.read");
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={reading}
      className={className}
      onClick={() => {
        if (reading) {
          stopSpeaking();
          setReading(false);
          return;
        }
        setReading(true);
        speak(plainText(markdown), loadReadAloud(), () => setReading(false));
      }}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M11 5 6 9H3v6h3l5 4z" />
        {reading ? (
          <path d="M16 9v6M20 9v6" />
        ) : (
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        )}
      </svg>
    </button>
  );
}
