import { currentLocale } from "../i18n/i18n.ts";

export type AuthFailure = { message?: string | undefined; status: number };

export function formatDate(value: Date | string): string {
  return new Intl.DateTimeFormat(currentLocale()).format(new Date(value));
}

export function authFailure(error: AuthFailure, fallback: string): Error {
  return new Error(error.message ?? fallback);
}
