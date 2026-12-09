import { z } from "zod";

/** Models the Mac app downloads and runs itself (D-197, D-200). */
export const localDictationModelSchema = z.enum([
  "parakeet-v3",
  "canary-180m",
  "whisper-turbo",
]);
export const localReadingModelSchema = z.enum(["supertonic-3"]);
export const localVoiceModelSchema = z.enum([
  ...localDictationModelSchema.options,
  ...localReadingModelSchema.options,
]);

/** Supertonic 3 ships ten voices, numbered 0 to 9. */
export const supertonicSpeakers = 10;

/** Who turns speech into text. */
export const dictationEngineSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("local"), model: localDictationModelSchema }),
  z.object({
    kind: z.literal("api"),
    workspaceId: z.string(),
    providerId: z.string(),
    model: z.string(),
  }),
]);

/** Who reads the answers aloud. */
export const readingEngineSchema = z.discriminatedUnion("kind", [
  /** The Mac's voices, through the page's speechSynthesis; null is the system's. */
  z.object({ kind: z.literal("mac"), voiceURI: z.string().nullable() }),
  z.object({
    kind: z.literal("local"),
    model: localReadingModelSchema,
    speaker: z
      .number()
      .int()
      .min(0)
      .max(supertonicSpeakers - 1),
  }),
  z.object({
    kind: z.literal("api"),
    workspaceId: z.string(),
    providerId: z.string(),
    model: z.string(),
    voice: z.string(),
  }),
]);

/** What a provider of the workspace offers for voice (Réglages › Voix). */
export const voiceProviderSchema = z.object({
  providerId: z.string(),
  name: z.string(),
  preset: z.enum(["openai", "elevenlabs"]),
  dictationModels: z.array(z.string()),
  readingModels: z.array(z.string()),
  voices: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** At most what one answer read aloud needs: longer is cut by the page. */
export const maxSpokenChars = 4_000;

export const speakRequestSchema = z.strictObject({
  providerId: z.string(),
  model: z.string().min(1).max(100),
  voice: z.string().min(1).max(100),
  text: z.string().min(1).max(maxSpokenChars),
});

export const transcriptSchema = z.object({ text: z.string() });

export type LocalDictationModel = z.infer<typeof localDictationModelSchema>;
export type LocalReadingModel = z.infer<typeof localReadingModelSchema>;
export type LocalVoiceModel = z.infer<typeof localVoiceModelSchema>;
export type DictationEngine = z.infer<typeof dictationEngineSchema>;
export type ReadingEngine = z.infer<typeof readingEngineSchema>;
export type VoiceProvider = z.infer<typeof voiceProviderSchema>;
export type SpeakRequest = z.infer<typeof speakRequestSchema>;
export type Transcript = z.infer<typeof transcriptSchema>;
