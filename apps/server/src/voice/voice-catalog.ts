import type { VoiceProvider } from "@chagent/shared";
import type { Logger } from "pino";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { asChagent } from "../runs/model.ts";

export type VoicePreset = "openai" | "elevenlabs";
export type VoiceDescription = VoiceProvider["voices"][number];

type VoiceCatalog = {
  dictationModels: string[];
  readingModels: string[];
  voices: VoiceDescription[];
};

/** OpenAI's fixed voices, named as their identifiers. */
function fixedVoices(names: string[]): VoiceDescription[] {
  return names.map((name) => ({ id: name, name }));
}

const catalogs: Record<VoicePreset, VoiceCatalog> = {
  openai: {
    dictationModels: [
      "gpt-4o-transcribe",
      "gpt-4o-mini-transcribe",
      "whisper-1",
    ],
    readingModels: ["gpt-4o-mini-tts", "tts-1", "tts-1-hd"],
    voices: fixedVoices([
      "alloy",
      "ash",
      "ballad",
      "coral",
      "echo",
      "fable",
      "nova",
      "onyx",
      "sage",
      "shimmer",
      "verse",
    ]),
  },
  elevenlabs: {
    dictationModels: ["scribe_v2", "scribe_v1"],
    readingModels: ["eleven_multilingual_v2", "eleven_flash_v2_5", "eleven_v3"],
    // A workspace's own voices, read from the provider (listElevenLabsVoices).
    voices: [],
  },
};

export function isVoicePreset(preset: string): preset is VoicePreset {
  return preset === "openai" || preset === "elevenlabs";
}

export function voiceCatalog(preset: VoicePreset): VoiceCatalog {
  return catalogs[preset];
}

const elevenLabsVoicesSchema = z.object({
  voices: z.array(z.object({ voice_id: z.string(), name: z.string() })),
});

type ElevenLabsAccess = { baseUrl: string; apiKey: string };

/**
 * The workspace's ElevenLabs voices. A provider that cannot answer leaves the
 * list empty: one broken provider does not hide the others.
 */
export async function listElevenLabsVoices(
  { baseUrl, apiKey }: ElevenLabsAccess,
  logger?: Logger,
): Promise<VoiceDescription[]> {
  try {
    const url = `${baseUrl.replace(/\/+$/, "")}/voices`;
    const response = await asChagent(url, {
      headers: { "xi-api-key": apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new AppError(
        "PROVIDER_UNREACHABLE",
        "providers:errors.providerUnreachable",
      );
    }
    const parsed = elevenLabsVoicesSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new AppError(
        "PROVIDER_UNREACHABLE",
        "providers:errors.providerUnreachable",
      );
    }
    return parsed.data.voices.map((voice) => ({
      id: voice.voice_id,
      name: voice.name,
    }));
  } catch (cause) {
    logger?.warn(
      { err: cause, providerBaseUrl: baseUrl },
      "Could not list ElevenLabs voices",
    );
    return [];
  }
}
