import { z } from "zod";

/** What the consent window shows (D-198): who asks, why, and for which app. */
export const consentRequestSchema = z.object({
  locale: z.string(),
  agent: z.string(),
  workspace: z.string(),
  title: z.string(),
  goal: z.string(),
  /** The app in front when the agent asked; null when it is chagent itself. */
  app: z.string().nullable(),
});

/** The person's answer; the window closing or two minutes passing mean refused. */
export const consentChoiceSchema = z.discriminatedUnion("granted", [
  z.object({ granted: z.literal(false) }),
  z.object({ granted: z.literal(true), scope: z.enum(["app", "screen"]) }),
]);

/** What the banner shows while an agent has the screen. */
export const bannerStateSchema = z.object({
  locale: z.string(),
  agent: z.string(),
  /** The app it may use, or null for the whole screen. */
  app: z.string().nullable(),
  /** When the session started, in ms since the epoch: the banner counts from it. */
  startedAt: z.number(),
});

export type ConsentRequest = z.infer<typeof consentRequestSchema>;
export type ConsentChoice = z.infer<typeof consentChoiceSchema>;
export type BannerState = z.infer<typeof bannerStateSchema>;

export const hostChannels = {
  consentRequest: "host:consent-request",
  consentAnswer: "host:consent-answer",
  bannerState: "host:banner-state",
  bannerStop: "host:banner-stop",
} as const;

/** `window.consent`, in the consent window. */
export type ConsentApi = {
  request(): Promise<ConsentRequest>;
  answer(choice: ConsentChoice): void;
};

/** `window.banner`, in the banner window. */
export type BannerApi = {
  onState(listener: (state: BannerState) => void): void;
  stop(): void;
};
