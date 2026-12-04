import { expect, test } from "vitest";
import { providerBrand } from "./provider-brand.ts";

test.each([
  ["opencode-go", "opencode", "OpenCode Go", false],
  ["deepseek", "deepseek", "DeepSeek", false],
  ["openai-compatible", null, "Compatible OpenAI", false],
  ["chatgpt", "openai", "ChatGPT", true],
  ["claude", "claude", "Claude", true],
] as const)("%s → %s", (preset, brand, label, subscription) => {
  expect(providerBrand(preset)).toEqual({ brand, label, subscription });
});
