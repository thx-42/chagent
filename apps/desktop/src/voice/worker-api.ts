import { localDictationModelSchema } from "@chagent/shared";
import { z } from "zod";

/** Between the main process and the voice process (D-197, D-200). */
export const voiceRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("transcribe"),
    id: z.number(),
    model: localDictationModelSchema,
    modelDir: z.string(),
    /** ISO 639-1, such as `fr`: Canary and Whisper want to be told. */
    language: z.string(),
    samples: z.instanceof(Float32Array),
  }),
  z.object({
    kind: z.literal("speak"),
    id: z.number(),
    modelDir: z.string(),
    text: z.string(),
    language: z.string(),
    speaker: z.number(),
    speed: z.number(),
  }),
]);

export const voiceReplySchema = z.union([
  z.object({ id: z.number(), ok: z.literal(true), text: z.string() }),
  z.object({
    id: z.number(),
    ok: z.literal(true),
    samples: z.instanceof(Float32Array),
    sampleRate: z.number(),
  }),
  z.object({ id: z.number(), ok: z.literal(false), error: z.string() }),
]);

export type VoiceRequest = z.infer<typeof voiceRequestSchema>;
export type VoiceReply = z.infer<typeof voiceReplySchema>;
