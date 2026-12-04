import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";

/** User-facing message for a failed request. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return i18n.t("settings:error.generic");
}
