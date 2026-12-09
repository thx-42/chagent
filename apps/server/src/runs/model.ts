import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { ApiKeyPreset } from "@chagent/shared";
import type { LanguageModel } from "ai";
import { AppError } from "../errors.ts";

/**
 * A provider that stops sending would hold the run, and its computer, for
 * ever: the step fails instead (reasoning counts as output).
 */
export const modelTimeout = { firstChunkMs: 180_000, chunkMs: 120_000 };
export type ModelTimeout = typeof modelTimeout;

export type ModelFactory = (input: {
  preset: ApiKeyPreset;
  providerName: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  headers?: Record<string, string>;
}) => LanguageModel;

/**
 * We announce ourselves as chagent. Set on the request itself: the SDK's own
 * per-call user agent would otherwise replace the provider's header.
 */
export const asChagent: typeof fetch = (url, init) => {
  const headers = new Headers(init?.headers);
  headers.set("user-agent", "chagent");
  return fetch(url, { ...init, headers });
};

/**
 * OpenAI and Anthropic speak their own API (Responses, Messages); every other
 * preset is OpenAI-compatible.
 */
export const apiKeyModel: ModelFactory = (input) => {
  const { preset, baseUrl: baseURL, apiKey, modelId } = input;
  if (preset === "elevenlabs") {
    throw new AppError("VOICE_ONLY_PROVIDER", "providers:errors.voiceOnly");
  }
  const common = {
    baseURL,
    apiKey,
    headers: { ...input.headers },
    fetch: asChagent,
  };
  if (preset === "openai") {
    return createOpenAI(common)(modelId);
  }
  if (preset === "anthropic") {
    return createAnthropic(common)(modelId);
  }
  return createOpenAICompatible({
    ...common,
    name: input.providerName,
    includeUsage: true,
  })(modelId);
};
