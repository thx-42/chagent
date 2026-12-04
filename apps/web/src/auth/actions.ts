import {
  type RegistrationContext,
  registrationContextSchema,
  type SetupStatus,
  setupStatusSchema,
} from "@chagent/shared";
import { ApiError, api } from "../lib/api.ts";
import { authClient } from "./client.ts";

/** A better-auth error is a plain object, not an Error instance. */
type PasskeyError = {
  code?: string | undefined;
  message?: string | undefined;
  status: number;
};

function passkeyMessage(error: PasskeyError): string {
  if (error.code === "ERROR_CEREMONY_ABORTED") {
    return "Création de la passkey annulée. Réessayez quand vous voulez.";
  }
  if (error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
    return "Cet appareil possède déjà une passkey pour cette instance. Connectez-vous avec elle.";
  }
  if (error.message !== undefined && !error.code?.startsWith("ERROR_")) {
    return error.message;
  }
  return "La création de la passkey a échoué. Vérifiez que cet appareil autorise les passkeys, puis réessayez.";
}

function signInMessage(error: PasskeyError): string {
  if (error.code === "ERROR_CEREMONY_ABORTED") {
    return "Connexion annulée. Réessayez quand vous voulez.";
  }
  if (error.message !== undefined && !error.code?.startsWith("ERROR_")) {
    return error.message;
  }
  return "Cette passkey n’est pas reconnue sur cette instance. Essayez avec un appareil déjà enregistré.";
}

async function registerPasskey(context: string, name: string): Promise<void> {
  const result = await authClient.passkey.addPasskey({ context, name });
  if (result.error) {
    const code = "code" in result.error ? result.error.code : "PASSKEY_FAILED";
    throw new ApiError(
      code ?? "PASSKEY_FAILED",
      passkeyMessage(result.error),
      result.error.status,
    );
  }
}

export function setupStatus(): Promise<SetupStatus> {
  return api("/api/setup", setupStatusSchema);
}

export async function createAccount(input: {
  token: string;
  handle: string;
  displayName: string;
}): Promise<RegistrationContext> {
  return api("/api/setup", registrationContextSchema, { body: input });
}

export function startRecovery(token: string): Promise<RegistrationContext> {
  return api("/api/recovery", registrationContextSchema, { body: { token } });
}

export function addThisDevicePasskey(
  context: string,
  name: string,
): Promise<void> {
  return registerPasskey(context, name);
}

export async function signInWithPasskey(): Promise<void> {
  const result = await authClient.signIn.passkey();
  if (result.error) {
    throw new ApiError(
      "code" in result.error ? result.error.code : "PASSKEY_FAILED",
      signInMessage(result.error),
      result.error.status,
    );
  }
}
