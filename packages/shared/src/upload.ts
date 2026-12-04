import { z } from "zod";

/** At most this much per file sent in a conversation. */
export const uploadMaxBytes = 20 * 1024 * 1024;

/** A file a member sent in a conversation, named later with # (T11). */
export const uploadSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(255),
  mediaType: z.string(),
  size: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
});

export const uploadsSchema = z.object({ files: z.array(uploadSchema) });

export type Upload = z.infer<typeof uploadSchema>;
