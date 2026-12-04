import { i18n } from "../i18n/i18n.ts";

/** A better-auth error is a plain object, not an Error instance. */
export type AuthFailure = {
  code?: string | undefined;
  message?: string | undefined;
  status: number;
};

const messages = {
  INVALID_EMAIL_OR_PASSWORD: "errors.invalidEmailOrPassword",
  INVALID_PASSWORD: "errors.invalidPassword",
  PASSWORD_TOO_SHORT: "errors.passwordTooShort",
  PASSWORD_TOO_LONG: "errors.passwordTooLong",
  INVALID_CODE: "errors.invalidCode",
  INVALID_BACKUP_CODE: "errors.invalidBackupCode",
  INVALID_TWO_FACTOR_COOKIE: "errors.invalidTwoFactorCookie",
  ACCOUNT_TEMPORARILY_LOCKED: "errors.accountTemporarilyLocked",
  TOTP_ALREADY_ENABLED: "errors.totpAlreadyEnabled",
  USER_ALREADY_HAS_PASSWORD: "errors.userAlreadyHasPassword",
} as const;

type MessageKey = `auth:${(typeof messages)[keyof typeof messages]}`;

function knownKey(code: string): MessageKey | undefined {
  const entry = Object.entries(messages).find(([name]) => name === code);
  return entry === undefined ? undefined : `auth:${entry[1]}`;
}

/** Better Auth answers in English: the user reads the interface language. */
export function authMessage(failure: AuthFailure, fallback: string): string {
  if (failure.status === 429) {
    return i18n.t("auth:errors.rateLimited");
  }
  const key = failure.code === undefined ? undefined : knownKey(failure.code);
  return key === undefined ? fallback : i18n.t(key);
}
