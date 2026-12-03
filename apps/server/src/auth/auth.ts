import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { AppError } from "../errors.ts";
import { clientIpHeader } from "../http/client-ip.ts";
import { passkeyHooks } from "./passkey-hooks.ts";
import type { RegistrationGate } from "./registration.ts";

const passkeyLimit = { window: 60, max: 20 };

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
              "Les informations d’inscription ont changé. Recommencez l’inscription.",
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
    disabledPaths: ["/sign-up/email", "/sign-in/email", "/update-user"],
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
      customRules: { "/get-session": false, "/passkey/*": passkeyLimit },
    },
    user: {
      additionalFields: {
        handle: { type: "string", unique: true, input: false },
      },
    },
    hooks: { before: passkeyHooks(db) },
    plugins: [registrationPasskey(origin, registration)],
  });
}

export type Auth = ReturnType<typeof createAuth>;
