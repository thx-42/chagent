import { z } from "zod";
import { handleSchema } from "./agent.ts";

const tokenSchema = z.string().min(1).max(128);

export const setupStatusSchema = z.object({ installed: z.boolean() });

export const setupRequestSchema = z.strictObject({
  token: tokenSchema,
  handle: handleSchema,
  displayName: z.string().trim().min(1).max(64),
});

export const recoveryRequestSchema = z.strictObject({ token: tokenSchema });

/** Short-lived value to pass as `context` to the passkey registration. */
export const registrationContextSchema = z.object({ context: z.string() });

export type SetupStatus = z.infer<typeof setupStatusSchema>;
export type SetupRequest = z.infer<typeof setupRequestSchema>;
export type RecoveryRequest = z.infer<typeof recoveryRequestSchema>;
export type RegistrationContext = z.infer<typeof registrationContextSchema>;
