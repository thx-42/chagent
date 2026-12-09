import { z } from "@felis/shared";
import { i18n } from "../i18n/i18n.ts";
import { ApiError, api } from "../lib/api.ts";
import { type AuthFailure, authMessage } from "./auth-messages.ts";
import { authClient } from "./client.ts";

const signInResultSchema = z.object({
  twoFactorRedirect: z.boolean().optional(),
  twoFactorMethods: z.array(z.string()).optional(),
});

/** What can finish a sign-in after the password. */
export type SecondFactorMethod = "passkey" | "totp";

function isMethod(value: string): value is SecondFactorMethod {
  return value === "passkey" || value === "totp";
}

function failed(error: ApiError, fallback: string): ApiError {
  const message = authMessage(error, fallback);
  return new ApiError(error.code, message, error.status);
}

async function call<T>(run: () => Promise<T>, fallback: string): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) throw failed(error, fallback);
    throw error;
  }
}

/** Resolves to what is still needed to sign in, or to nothing when signed in. */
export async function signInWithPassword(
  handle: string,
  password: string,
): Promise<SecondFactorMethod[] | undefined> {
  const result = await call(
    () =>
      api("/api/sign-in/password", signInResultSchema, {
        body: { handle: handle.replace(/^@/, ""), password, rememberMe: true },
      }),
    i18n.t("auth:errors.signInFailed"),
  );
  if (result.twoFactorRedirect !== true) return undefined;
  return (result.twoFactorMethods ?? []).filter(isMethod);
}

/** Ends an installation or a recovery with the account's password. */
export async function finishWithPassword(
  context: string,
  password: string,
): Promise<void> {
  await call(
    () =>
      api("/api/setup/password", z.unknown(), { body: { context, password } }),
    i18n.t("auth:errors.passwordSaveFailed"),
  );
}

export type SecondFactor = "totp" | "backup";

export async function verifySecondFactor(
  kind: SecondFactor,
  code: string,
  trustDevice: boolean,
): Promise<void> {
  const body = { code: code.replace(/\s/g, ""), trustDevice };
  const result =
    kind === "totp"
      ? await authClient.twoFactor.verifyTotp(body)
      : await authClient.twoFactor.verifyBackupCode(body);
  if (result.error) {
    const failure: AuthFailure = result.error;
    throw new ApiError(
      failure.code ?? "INVALID_CODE",
      authMessage(failure, i18n.t("auth:errors.codeRejected")),
      failure.status,
    );
  }
}
