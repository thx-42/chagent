import type { QuotaWindow, SubscriptionQuotas } from "@chagent/shared";
import { z } from "zod";

const windowSchema = z
  .object({
    usedPercent: z.number(),
    windowDurationMins: z.number().nullable().optional(),
    resetsAt: z.number().nullable().optional(),
  })
  .nullable()
  .optional();

const snapshotSchema = z.object({
  primary: windowSchema,
  secondary: windowSchema,
});

function windowOf(value: z.infer<typeof windowSchema>): QuotaWindow | null {
  if (!value) return null;
  return {
    usedPercent: Math.min(100, Math.max(0, value.usedPercent)),
    windowMinutes: value.windowDurationMins ?? null,
    resetsAt: value.resetsAt
      ? new Date(value.resetsAt * 1000).toISOString()
      : null,
  };
}

/** ChatGPT's 5-hour and weekly windows, from Codex's rate limit snapshot. */
export function quotasOf(snapshot: unknown): SubscriptionQuotas | null {
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success) return null;
  return {
    primary: windowOf(parsed.data.primary),
    secondary: windowOf(parsed.data.secondary),
  };
}
