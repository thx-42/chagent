import { expect, test } from "vitest";
import { modelFamily, prettyModel } from "./model-name.ts";

test.each([
  ["deepseek-v4.1-flash", "DeepSeek v4.1 Flash"],
  ["deepseek-chat", "DeepSeek Chat"],
  ["gpt-4o-mini", "GPT-4o Mini"],
  ["gpt-5", "GPT-5"],
  ["o3-mini", "o3 Mini"],
  ["claude-sonnet-4-5", "Claude Sonnet 4.5"],
  ["claude-3-5-haiku-20241022", "Claude 3.5 Haiku"],
  ["qwen3-235b-a22b-instruct", "Qwen3 235B A22B Instruct"],
  ["moonshotai/kimi-k2", "Kimi K2"],
  ["glm-4.6", "GLM 4.6"],
  ["llama3.1:8b", "Llama3.1 8B"],
  ["minimax-m2", "MiniMax M2"],
  ["sonnet", "Claude Sonnet"],
  ["opus", "Claude Opus"],
  ["haiku", "Claude Haiku"],
  ["fable", "Claude Fable"],
  ["demo", "Demo"],
])("%s → %s", (id, pretty) => {
  expect(prettyModel(id)).toBe(pretty);
});

test("finds whose model it is, even behind a vendor prefix", () => {
  expect(modelFamily("deepseek-v4.1-flash")).toBe("deepseek");
  expect(modelFamily("openai/gpt-4o")).toBe("openai");
  expect(modelFamily("o3-mini")).toBe("openai");
  expect(modelFamily("glm-4.6")).toBe("zhipu");
  expect(modelFamily("sonnet")).toBe("claude");
  expect(modelFamily("opus")).toBe("claude");
  expect(modelFamily("haiku")).toBe("claude");
  expect(modelFamily("fable")).toBe("claude");
  expect(modelFamily("demo")).toBeUndefined();
});
