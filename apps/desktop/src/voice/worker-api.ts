import { z } from "zod";

/** Between the main process and the dictation process (D-197). */
export const transcribeRequestSchema = z.object({
  id: z.number(),
  modelDir: z.string(),
  samples: z.instanceof(Float32Array),
});

export const transcribeReplySchema = z.discriminatedUnion("ok", [
  z.object({ id: z.number(), ok: z.literal(true), text: z.string() }),
  z.object({ id: z.number(), ok: z.literal(false), error: z.string() }),
]);

export type TranscribeRequest = z.infer<typeof transcribeRequestSchema>;
export type TranscribeReply = z.infer<typeof transcribeReplySchema>;
