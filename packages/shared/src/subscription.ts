import { z } from "zod";

/** One usage window of a subscription, as its CLI reports it. */
export const quotaWindowSchema = z.object({
  usedPercent: z.number().min(0).max(100),
  windowMinutes: z.number().int().positive().nullable(),
  resetsAt: z.iso.datetime().nullable(),
});

export const subscriptionQuotasSchema = z.object({
  /** The short window (5 hours for ChatGPT). */
  primary: quotaWindowSchema.nullable(),
  /** The long window (a week for ChatGPT). */
  secondary: quotaWindowSchema.nullable(),
});

/** A ChatGPT device-code login waiting for the user (D-041). */
export const chatgptLoginSchema = z.object({
  verificationUrl: z.url({ protocol: /^https$/ }),
  userCode: z.string().min(1).max(32),
});

export const subscriptionStatusSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("disconnected") }),
  z.object({ state: z.literal("pending"), login: chatgptLoginSchema }),
  z.object({
    state: z.literal("connected"),
    email: z.string().nullable(),
    plan: z.string().nullable(),
    /** Null when the subscription exposes no usage (Claude, D-040). */
    quotas: subscriptionQuotasSchema.nullable(),
  }),
  z.object({ state: z.literal("error"), message: z.string() }),
]);

/** The token printed by `claude setup-token` (D-040). */
export const connectClaudeSchema = z.strictObject({
  token: z
    .string()
    .trim()
    .regex(/^sk-ant-oat\d{2}-[\w-]{20,500}$/, "expected a claude setup-token"),
});

export const chatgptConnectionSchema = z.object({
  providerId: z.string(),
  login: chatgptLoginSchema,
});

export type ChatgptConnection = z.infer<typeof chatgptConnectionSchema>;
export type QuotaWindow = z.infer<typeof quotaWindowSchema>;
export type SubscriptionQuotas = z.infer<typeof subscriptionQuotasSchema>;
export type ChatgptLogin = z.infer<typeof chatgptLoginSchema>;
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;
export type ConnectClaude = z.infer<typeof connectClaudeSchema>;
