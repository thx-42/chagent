import {
  type RegistrationContext,
  registrationContextSchema,
  type SetupStatus,
  setupStatusSchema,
} from "@chagent/shared";
import { i18n } from "../i18n/i18n.ts";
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
    return i18n.t("auth:passkeyErrors.creationCancelled");
  }
  if (error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
    return i18n.t("auth:passkeyErrors.creationAlreadyRegistered");
  }
  if (error.message !== undefined && !error.code?.startsWith("ERROR_")) {
    return error.message;
  }
  return i18n.t("auth:passkeyErrors.creationFailed");
}

function signInMessage(error: PasskeyError): string {
  if (error.code === "ERROR_CEREMONY_ABORTED") {
    return i18n.t("auth:passkeyErrors.signInCancelled");
  }
  if (error.message !== undefined && !error.code?.startsWith("ERROR_")) {
    return error.message;
  }
  return i18n.t("auth:passkeyErrors.signInNotRecognized");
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
