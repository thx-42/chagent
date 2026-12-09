import type {
  ChagentDesktop,
  LocalVoiceModel,
  VoiceModels,
} from "@chagent/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

/** The models of this Mac and what they are doing; nothing outside the Mac app. */
export function useVoiceModels(bridge: ChagentDesktop | undefined) {
  const { t } = useTranslation("settings");
  const [models, setModels] = useState<VoiceModels | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (bridge === undefined) return;
    let live = true;
    const off = bridge.onVoice(setModels);
    bridge.voice().then(
      (next) => {
        if (live) setModels(next);
      },
      () => {
        if (live) setError(t("voice.model.actionFailed"));
      },
    );
    return () => {
      live = false;
      off();
    };
  }, [bridge, t]);
  const run = async (action: () => Promise<VoiceModels>) => {
    setBusy(true);
    setError(null);
    try {
      setModels(await action());
    } catch {
      setError(t("voice.model.actionFailed"));
    } finally {
      setBusy(false);
    }
  };
  return {
    models,
    busy,
    error,
    install: (model: LocalVoiceModel) =>
      void (bridge && run(() => bridge.installVoice(model))),
    remove: (model: LocalVoiceModel) =>
      void (bridge && run(() => bridge.removeVoice(model))),
  };
}

export type VoiceModelsControl = ReturnType<typeof useVoiceModels>;
