import { z } from "zod";

/** The server's VAPID public key, given to the browser before subscribing. */
export const pushKeySchema = z.object({
  publicKey: z.string().min(1),
});

/** A push message's payload: what the notification shows and where it leads. */
export const pushNoticeSchema = z.strictObject({
  title: z.string().min(1),
  body: z.string(),
  url: z.string().min(1),
  tag: z.string().min(1).optional(),
  /**
   * An action waiting for a human's yes or no: the notification offers both
   * buttons, which answer without opening the app (D-183).
   */
  approval: z
    .strictObject({
      toolCallId: z.string().min(1),
      allow: z.string().min(1),
      deny: z.string().min(1),
    })
    .optional(),
});

/** A browser's subscription, as `PushManager.subscribe()` returns it. */
export const pushSubscriptionSchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }),
  keys: z.strictObject({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

/** The endpoint to forget when notifications are turned off. */
export const pushUnsubscribeSchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }),
});

export type PushKey = z.infer<typeof pushKeySchema>;
export type PushNotice = z.infer<typeof pushNoticeSchema>;
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
export type PushUnsubscribe = z.infer<typeof pushUnsubscribeSchema>;
