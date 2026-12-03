import { z } from "zod";

export * from "./agent.ts";

export const healthSchema = z.object({
  status: z.literal("ok"),
  name: z.literal("chagent"),
});

export type Health = z.infer<typeof healthSchema>;
