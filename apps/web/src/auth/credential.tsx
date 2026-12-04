import { useState } from "react";
import { addThisDevicePasskey } from "./actions.ts";
import { finishWithPassword } from "./password-actions.ts";
import { checkNewPassword, NewPasswordFields } from "./password-fields.tsx";
import {
  passkeysAvailable,
  type SignInMethod,
  SignInMethodChoice,
} from "./sign-in-method.tsx";

/** How a new account, or a recovered one, will sign in. */
export type Credential = {
  method: SignInMethod;
  password: string;
  confirmation: string;
};

export function useCredential() {
  return useState<Credential>(() => ({
    method: passkeysAvailable() ? "passkey" : "password",
    password: "",
    confirmation: "",
  }));
}

export function credentialError(credential: Credential): string | undefined {
  if (credential.method === "passkey") return undefined;
  return checkNewPassword(credential.password, credential.confirmation);
}

/** Ends a registration context with a passkey on this device or a password. */
export async function finishRegistration(
  context: string,
  credential: Credential,
  passkeyName: string,
): Promise<void> {
  if (credential.method === "passkey") {
    await addThisDevicePasskey(context, passkeyName);
  } else {
    await finishWithPassword(context, credential.password);
  }
}

export function CredentialFields({
  idPrefix,
  credential,
  onChange,
}: {
  idPrefix: string;
  credential: Credential;
  onChange: (credential: Credential) => void;
}) {
  return (
    <>
      <SignInMethodChoice
        value={credential.method}
        onChange={(method) => onChange({ ...credential, method })}
      />
      {credential.method === "password" ? (
        <NewPasswordFields
          idPrefix={idPrefix}
          password={credential.password}
          confirmation={credential.confirmation}
          onPassword={(password) => onChange({ ...credential, password })}
          onConfirmation={(confirmation) =>
            onChange({ ...credential, confirmation })
          }
        />
      ) : null}
    </>
  );
}
