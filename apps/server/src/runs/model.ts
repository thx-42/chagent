import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

export type ModelFactory = (input: {
  providerName: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
}) => LanguageModel;

export const openAiCompatibleModel: ModelFactory = ({
  providerName,
  baseUrl,
  apiKey,
  modelId,
}) =>
  createOpenAICompatible({
    name: providerName,
    baseURL: baseUrl,
    apiKey,
    headers: { "user-agent": "chagent" },
    includeUsage: true,
  })(modelId);
