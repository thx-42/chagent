import {
  type DictationEngine,
  maxSpokenChars,
  type ReadingEngine,
  transcriptSchema,
  type VoiceProvider,
  voiceProviderSchema,
  z,
} from "@chagent/shared";
import { useQueries } from "@tanstack/react-query";
import { currentLocale, i18n } from "../i18n/i18n.ts";
import { ApiError, api, apiBinary } from "../lib/api.ts";
import { wavOf } from "./wav.ts";

const voicePath = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/voice`;

/** A provider that can listen or speak, with the workspace it belongs to. */
export type VoiceSource = VoiceProvider & { workspaceId: string };

/** The providers of these workspaces that can listen or speak (ElevenLabs, OpenAI). */
export function useVoiceSources(workspaceIds: readonly string[]): {
  sources: VoiceSource[];
  loading: boolean;
} {
  return useQueries({
    queries: workspaceIds.map((workspaceId) => ({
      queryKey: ["voice-providers", workspaceId],
      queryFn: (): Promise<VoiceProvider[]> =>
        api(
          `${voicePath(workspaceId)}/providers`,
          z.array(voiceProviderSchema),
        ),
    })),
    combine: (results) => ({
      sources: results.flatMap((result, index) =>
        (result.data ?? []).map((provider) => ({
          ...provider,
          workspaceId: workspaceIds[index] ?? "",
        })),
      ),
      loading: results.some((result) => result.isPending),
    }),
  });
}

/** Sends what was said to the chosen provider; mono samples at 16 kHz. */
export async function transcribeByApi(
  engine: Extract<DictationEngine, { kind: "api" }>,
  samples: Float32Array,
): Promise<string> {
  const query = new URLSearchParams({
    providerId: engine.providerId,
    model: engine.model,
    language: currentLocale(),
  });
  const result = await apiBinary(
    `${voicePath(engine.workspaceId)}/transcribe?${query}`,
    transcriptSchema,
    {
      method: "POST",
      body: wavOf(samples, 16_000),
      contentType: "audio/wav",
    },
  );
  return result.text;
}

/** The provider's reading of a text, as an audio file. */
export async function speechByApi(
  engine: Extract<ReadingEngine, { kind: "api" }>,
  text: string,
): Promise<Blob> {
  const response = await fetch(`${voicePath(engine.workspaceId)}/speak`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "accept-language": currentLocale(),
      "content-type": "application/json",
    },
    body: JSON.stringify({
      providerId: engine.providerId,
      model: engine.model,
      voice: engine.voice,
      text: text.slice(0, maxSpokenChars),
    }),
  });
  if (!response.ok) {
    throw new ApiError(
      "SPEAK_FAILED",
      i18n.t("chat:readAloud.failed"),
      response.status,
    );
  }
  return response.blob();
}
