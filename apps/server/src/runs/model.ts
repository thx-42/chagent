import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

export type ModelFactory = (input: {
  providerName: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  headers?: Record<string, string>;
}) => LanguageModel;

export const openAiCompatibleModel: ModelFactory = ({
  providerName,
  baseUrl,
  apiKey,
  modelId,
  headers,
}) =>
  createOpenAICompatible({
    name: providerName,
    baseURL: baseUrl,
    apiKey,
    headers: { ...headers, "user-agent": "chagent" },
    includeUsage: true,
  })(modelId);
