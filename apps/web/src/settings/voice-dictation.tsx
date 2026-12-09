import type { ChagentDesktop, VoiceState } from "@chagent/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { Section } from "./section.tsx";

const mebibyte = 1024 ** 2;

/** Sizes as macOS shows them: 670 000 000 bytes read as "639 Mo". */
function megabytes(bytes: number): number {
  return Math.round(bytes / mebibyte);
}

function percentOf(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((done / total) * 100)));
}

function Progress({ done, total }: { done: number; total: number }) {
  const percent = percentOf(done, total);
  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="bar accent"
      >
        <i style={{ width: `${percent}%` }} />
      </div>
      <span className="mono text-ink-2 text-xs">{percent} %</span>
    </div>
  );
}

function StateControls({
  state,
  busy,
  onInstall,
  onRemove,
}: {
  state: VoiceState | null;
  busy: boolean;
  onInstall: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation("settings");
  if (state === null) return null;
  if (state.state === "installing") {
    return (
      <div className="flex items-center gap-3">
        <Progress done={state.done} total={state.total} />
        <Button size="sm" variant="ghost" onClick={onRemove} disabled={busy}>
          {t("voice.dictate.cancel")}
        </Button>
      </div>
    );
  }
  if (state.state === "installed") {
    return (
      <div className="flex items-center gap-2">
        <span className="chip text-ok">{t("voice.dictate.installed")}</span>
        <Button size="sm" variant="ghost" onClick={onRemove} disabled={busy}>
          {t("voice.dictate.remove")}
        </Button>
      </div>
    );
  }
  if (state.state === "failed") {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="text-danger text-sm">
          {t(`voice.dictate.failed.${state.reason}`)}
        </p>
        <Button size="sm" onClick={onInstall} disabled={busy}>
          {t("voice.dictate.retry")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" onClick={onInstall} disabled={busy}>
        {t("voice.dictate.install")}
      </Button>
    </div>
  );
}

/** The model's name and the room it takes, from the size the bridge reports. */
function DictationHeader({ languages }: { languages: string }) {
  const { t } = useTranslation("settings");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex size-[34px] flex-none items-center justify-center rounded-[9px] bg-accent-soft text-accent">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-semibold text-sm">{t("voice.dictate.name")}</h3>
        <p className="t3 text-sm">{languages}</p>
      </div>
    </div>
  );
}

function ShortcutRow({ shortcutKey }: { shortcutKey: string }) {
  const { t } = useTranslation("settings");
  return (
    <div className="flex flex-col gap-1 border-line border-t pt-3">
      <div className="flex items-center gap-3 text-sm">
        <span className="flex-1">{t("voice.dictate.shortcut")}</span>
        <span className="kbd">{shortcutKey}</span>
      </div>
      <p className="t3 text-sm">
        {t("voice.dictate.sendHint", { key: shortcutKey })}
      </p>
    </div>
  );
}

/** Listens to the bridge: what the model is doing, and whether the call failed. */
function useVoiceState(bridge: ChagentDesktop) {
  const [state, setState] = useState<VoiceState | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const off = bridge.onVoice((next) => setState(next));
    bridge.voice().then(
      (next) => {
        if (live) setState(next);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
      off();
    };
  }, [bridge]);
  return { state, failed, setState };
}

/** Runs an install or remove, with its busy state and the message on failure. */
function useVoiceAction(
  setState: (state: VoiceState) => void,
  failedMessage: string,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<VoiceState>) => {
    setBusy(true);
    setError(null);
    try {
      setState(await action());
    } catch {
      setError(failedMessage);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** Dictation on this Mac: its model, its download, its shortcut (D-197). */
export function DictationCard({ bridge }: { bridge: ChagentDesktop }) {
  const { t } = useTranslation("settings");
  const { state, failed, setState } = useVoiceState(bridge);
  const [bytes, setBytes] = useState<number | null>(null);
  const { busy, error, run } = useVoiceAction(
    setState,
    t("voice.dictate.actionFailed"),
  );

  useEffect(() => {
    if (state !== null && "bytes" in state) setBytes(state.bytes);
  }, [state]);

  const key = t("voice.dictate.shortcutKey");
  const languages =
    bytes === null
      ? t("voice.dictate.languagesNoSize")
      : t("voice.dictate.languages", { size: megabytes(bytes) });
  const problem = error ?? (failed ? t("voice.dictate.actionFailed") : null);
  return (
    <Section title={t("voice.dictate.title")}>
      <div className="card flex flex-col gap-3 px-[22px] py-5">
        <DictationHeader languages={languages} />
        <StateControls
          state={state}
          busy={busy}
          onInstall={() => void run(() => bridge.installVoice())}
          onRemove={() => void run(() => bridge.removeVoice())}
        />
        {problem === null ? null : (
          <p role="alert" className="text-danger text-sm">
            {problem}
          </p>
        )}
        <ShortcutRow shortcutKey={key} />
      </div>
    </Section>
  );
}
