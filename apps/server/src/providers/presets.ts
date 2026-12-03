import type { ProviderPreset } from "@chagent/shared";
import { AppError } from "../errors.ts";

const presetBaseUrls: Record<ProviderPreset, string | null> = {
  "opencode-go": "https://opencode.ai/zen/go/v1",
  deepseek: "https://api.deepseek.com/v1",
  "openai-compatible": null,
};

/** The base URL of a preset, or the user-supplied one for compatible APIs. */
export function resolveBaseUrl(
  preset: ProviderPreset,
  baseUrl: string | undefined,
): string {
  const configured = presetBaseUrls[preset];
  if (configured) return configured;
  if (!baseUrl) {
    throw new AppError(
      "INVALID_REQUEST",
      "Indiquez l’adresse de base du fournisseur puis réessayez.",
    );
  }
  return baseUrl;
}
