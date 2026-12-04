import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

const usage = {
  inputTokens: {
    total: 12,
    noCache: 12,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 3, text: 3, reasoning: undefined },
};

/** A remote model standing in for the provider: streams the given chunks. */
export function scriptedModel(chunks: string[], delayMs = 0) {
  const parts: LanguageModelV4StreamPart[] = [
    { type: "text-start", id: "t" },
    ...chunks.map((delta) => ({
      type: "text-delta" as const,
      id: "t",
      delta,
    })),
    { type: "text-end", id: "t" },
    { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage },
  ];
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: parts,
        chunkDelayInMs: delayMs,
      }),
    }),
  });
}

/** Streams a first chunk, then stays silent until the call is aborted. */
export function stallingModel(first: string) {
  return new MockLanguageModelV4({
    doStream: async ({ abortSignal }) => ({
      stream: new ReadableStream<LanguageModelV4StreamPart>({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "t" });
          controller.enqueue({ type: "text-delta", id: "t", delta: first });
          abortSignal?.addEventListener("abort", () =>
            controller.error(abortSignal.reason),
          );
        },
      }),
    }),
  });
}

export function failingModel(message: string) {
  return new MockLanguageModelV4({
    doStream: async () => {
      throw new Error(message);
    },
  });
}

/** A model that answers by calling one tool, the way a real one streams it. */
export function toolModel(toolName: string, input: unknown, text = "") {
  const parts: LanguageModelV4StreamPart[] = [
    ...(text
      ? [
          { type: "text-start" as const, id: "t" },
          { type: "text-delta" as const, id: "t", delta: text },
          { type: "text-end" as const, id: "t" },
        ]
      : []),
    {
      type: "tool-call",
      toolCallId: "call-1",
      toolName,
      input: JSON.stringify(input),
    },
    {
      type: "finish",
      finishReason: { unified: "tool-calls", raw: "tool_calls" },
      usage,
    },
  ];
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({ chunks: parts }),
    }),
  });
}
