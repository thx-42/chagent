import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { bearer, deviceAuthorization, twoFactor } from "better-auth/plugins";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { AppError } from "../errors.ts";
import { clientIpHeader } from "../http/client-ip.ts";
import { passkeyHooks } from "./passkey-hooks.ts";
import type { RegistrationGate } from "./registration.ts";

/** The only client that may ask for a device code: the Mac app (D-193). */
export const desktopClientId = "chagent-desktop";
const passkeyLimit = { window: 60, max: 20 };
/** Passwords and codes can be guessed: few tries per minute and per address. */
const guessLimit = { window: 60, max: 10 };
export const passwordLength = { min: 10, max: 128 };

async function registrationRequest<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    throw APIError.from(
      error.code === "HANDLE_TAKEN" ? "CONFLICT" : "FORBIDDEN",
      {
        code: error.code,
        message: error.message,
      },
    );
  }
}

function registrationPasskey(origin: string, registration: RegistrationGate) {
  return passkey({
    rpID: new URL(origin).hostname,
    rpName: "chagent",
    origin,
    registration: {
      requireSession: false,
      resolveUser: ({ context = null }) =>
        registrationRequest(async () => {
          const registrant = await registration.resolve(context);
          return {
            id: registrant.userId,
            name: registrant.handle,
            displayName: registrant.displayName,
          };
        }),
      afterVerification: ({ ctx, user, context = null }) =>
        registrationRequest(async () => {
          if (ctx.context.session?.user.id === user.id) return;
          const registrant = await registration.resolve(context);
          if (
            registrant.userId !== user.id ||
            registrant.handle !== user.name
          ) {
            throw new AppError(
              "REGISTRATION_CHANGED",
              "api:errors.registrationChanged",
            );
          }
          registration.commit(context, registrant);
        }),
    },
  });
}

export function createAuth(options: {
  db: Database;
  origin: string;
  secret: string;
  registration: RegistrationGate;
}) {
  const { db, origin, secret, registration } = options;
  return betterAuth({
    appName: "chagent",
    baseURL: origin,
    trustedOrigins: [origin],
    secret,
    database: drizzleAdapter(db, { provider: "sqlite" }),
    // Profile changes go through our own API: a client must not set avatar_path.
    // Accounts are created by the installation, and signing in by password
    // goes through /api/sign-in/password, which knows handles, not e-mails.
    // There is no e-mail to reset a password or to send a code to.
    disabledPaths: [
      "/sign-up/email",
      "/update-user",
      "/request-password-reset",
      "/reset-password",
      "/two-factor/send-otp",
      "/two-factor/verify-otp",
    ],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: passwordLength.min,
      maxPasswordLength: passwordLength.max,
    },
    telemetry: { enabled: false },
    advanced: {
      database: { generateId: newId },
      ipAddress: { ipAddressHeaders: [clientIpHeader] },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      // Read on every page load; it only checks a signed cookie.
      customRules: {
        "/get-session": false,
        "/passkey/*": passkeyLimit,
        "/sign-in/email": guessLimit,
        "/change-password": guessLimit,
        "/verify-password": guessLimit,
        "/two-factor/*": guessLimit,
        // First match wins: the app polls every few seconds while the owner
        // approves (RFC 8628), so polling is not limited like code guesses.
        "/device/token": { window: 60, max: 40 },
        "/device/*": guessLimit,
      },
    },
    user: {
      additionalFields: {
        handle: { type: "string", unique: true, input: false },
      },
    },
    hooks: { before: passkeyHooks(db) },
    plugins: [
      registrationPasskey(origin, registration),
      // A passkey account turns two-factor on to open the vault (D-097).
      twoFactor({ issuer: "chagent", allowPasswordless: true }),
      // The Mac app signs in through the browser, where passkeys live (D-193).
      bearer(),
      deviceAuthorization({
        expiresIn: "10m",
        interval: "3s",
        validateClient: (clientId) => clientId === desktopClientId,
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
