import { expect, test } from "vitest";
import { conversationHeaders } from "./presets.ts";

test("gives OpenCode Go one session per conversation, and others none", () => {
  expect(conversationHeaders("opencode-go", "thread-a")).toEqual({
    "x-opencode-session": "thread-a",
  });
  expect(conversationHeaders("deepseek", "thread-a")).toEqual({});
  expect(conversationHeaders("openai-compatible", "thread-a")).toEqual({});
});
