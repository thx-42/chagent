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

/** Same bounds as the server's Better Auth settings. */
export const passwordSchema = z.string().min(10).max(128);

/** Finishes an installation or a recovery with a password, not a passkey. */
export const passwordRegistrationSchema = z.strictObject({
  context: z.string().min(1).max(128),
  password: passwordSchema,
});

export const passwordSignInSchema = z.strictObject({
  handle: z.string().trim().toLowerCase().min(1).max(64),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().optional(),
});

/** For an account that has no password yet. */
export const newPasswordSchema = z.strictObject({ password: passwordSchema });

export type SetupStatus = z.infer<typeof setupStatusSchema>;
export type SetupRequest = z.infer<typeof setupRequestSchema>;
export type RecoveryRequest = z.infer<typeof recoveryRequestSchema>;
export type RegistrationContext = z.infer<typeof registrationContextSchema>;
export type PasswordRegistration = z.infer<typeof passwordRegistrationSchema>;
export type PasswordSignIn = z.infer<typeof passwordSignInSchema>;
export type NewPassword = z.infer<typeof newPasswordSchema>;
