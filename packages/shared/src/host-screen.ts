import { z } from "zod";

export const hostSessionId = z.string().min(1).max(100);

/** One action on the Mac's screen; coordinates are in the screenshot's pixels. */
export const hostInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("click"),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    button: z.enum(["left", "right"]).default("left"),
    double: z.boolean().default(false),
  }),
  z.object({ kind: z.literal("type"), text: z.string().min(1).max(5000) }),
  /** Such as ["command", "s"]: modifiers first, then one key. */
  z.object({
    kind: z.literal("key"),
    keys: z.array(z.string().min(1).max(20)).min(1).max(5),
  }),
  z.object({
    kind: z.literal("scroll"),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    dy: z.number().int().min(-50).max(50),
  }),
]);

export type HostInput = z.infer<typeof hostInputSchema>;
