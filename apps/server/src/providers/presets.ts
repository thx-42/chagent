import type { ApiKeyPreset, ProviderPreset } from "@chagent/shared";
import { AppError } from "../errors.ts";

const presetBaseUrls: Record<ApiKeyPreset, string | null> = {
  "opencode-go": "https://opencode.ai/inference/go/openai/v1",
  deepseek: "https://api.deepseek.com/v1",
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
  inception: "https://api.inceptionlabs.ai/v1",
  "openai-compatible": null,
};

/** The base URL of a preset, or the user-supplied one for compatible APIs. */
export function resolveBaseUrl(
  preset: ApiKeyPreset,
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

/** The vault reference of a provider reached by API key. */
export function apiKeyRefOf(source: { apiKeyRef: string | null }): string {
  if (!source.apiKeyRef) {
    throw new AppError(
      "NOT_AN_API_KEY_PROVIDER",
      "Ce fournisseur passe par un abonnement : il n’a pas de clé API.",
    );
  }
  return source.apiKeyRef;
}

/**
 * Headers a preset requires on every request of one conversation. OpenCode Go
 * asks third-party clients for a stable session id; ours is the thread id.
 * https://opencode.ai/v2/docs/console/go/#where-can-i-use-it
 */
export function conversationHeaders(
  preset: ProviderPreset,
  threadId: string,
): Record<string, string> {
  return preset === "opencode-go" ? { "x-opencode-session": threadId } : {};
}
