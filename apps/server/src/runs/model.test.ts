import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { streamText } from "ai";
import { expect, test } from "vitest";
import { apiKeyModel } from "./model.ts";

const chunk = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;

test("refuses ElevenLabs for a chat run", () => {
  expect(() =>
    apiKeyModel({
      preset: "elevenlabs",
      providerName: "voice",
      baseUrl: "https://api.elevenlabs.io/v1",
      apiKey: "key",
      modelId: "scribe_v2",
    }),
  ).toThrow(expect.objectContaining({ code: "VOICE_ONLY_PROVIDER" }));
});

test("calls a compatible API as chagent and streams its answer", async () => {
  let headers: IncomingHttpHeaders = {};
  let url = "";
  const server = createServer((request, response) => {
    headers = request.headers;
    url = request.url ?? "";
    response.writeHead(200, { "content-type": "text/event-stream" });
    for (const content of ["Bon", "jour"]) {
      response.write(chunk({ choices: [{ index: 0, delta: { content } }] }));
    }
    response.write(
      chunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
    );
    response.end("data: [DONE]\n\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const model = apiKeyModel({
      preset: "openai-compatible",
      providerName: "local",
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: "sk-test",
      modelId: "demo",
      headers: { "x-opencode-session": "thread-a" },
    });
    expect(await streamText({ model, prompt: "Salut" }).text).toBe("Bonjour");
    expect(url).toBe("/v1/chat/completions");
    expect(headers.authorization).toBe("Bearer sk-test");
    expect(headers["x-opencode-session"]).toBe("thread-a");
    expect(headers["user-agent"]).toMatch(/^chagent\b/);
  } finally {
    server.close();
  }
});
