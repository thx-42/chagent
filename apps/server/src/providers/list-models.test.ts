import { createServer, type Server } from "node:http";
import type { ApiKeyPreset } from "@chagent/shared";
import { generateText } from "ai";
import { afterAll, beforeAll, expect, test } from "vitest";
import { apiKeyModel } from "../runs/model.ts";
import { checkApiKey, listModels } from "./list-models.ts";

const apiKey = "sk-test";
let server: Server;
let baseUrl: string;
const seen: { url: string; agent: string }[] = [];

/** A provider whose model list is public, as OpenRouter's and Inception's. */
beforeAll(async () => {
  server = createServer((request, response) => {
    const url = request.url ?? "";
    seen.push({ url, agent: request.headers["user-agent"] ?? "" });
    const json = (status: number, body: unknown) =>
      response
        .writeHead(status, { "content-type": "application/json" })
        .end(JSON.stringify(body));
    const bearer = request.headers.authorization === `Bearer ${apiKey}`;
    const anthropic =
      request.headers["x-api-key"] === apiKey &&
      request.headers["anthropic-version"] === "2023-06-01";
    if (url.startsWith("/v1/models")) {
      return json(200, { data: [{ id: "m" }] });
    }
    if (url === "/v1/messages" && anthropic) {
      return json(200, {
        type: "message",
        id: "msg_1",
        role: "assistant",
        model: "m",
        content: [{ type: "text", text: "Bonjour" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    }
    return json(bearer ? 200 : 401, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Pas de port.");
  baseUrl = `http://127.0.0.1:${address.port}/v1`;
});

afterAll(() => {
  server.close();
});

test.each<[ApiKeyPreset, string]>([
  ["openrouter", "/v1/key"],
  ["inception", "/v1/chat/completions"],
])("%s: refuses a wrong key despite a public list", async (preset, url) => {
  await expect(
    checkApiKey({ preset, baseUrl, apiKey: "faux" }),
  ).rejects.toMatchObject({ code: "PROVIDER_REJECTED" });
  seen.length = 0;
  await checkApiKey({ preset, baseUrl, apiKey });
  expect(seen.map((request) => request.url)).toEqual([url, "/v1/models"]);
});

test("lists Anthropic's models and talks its Messages API", async () => {
  seen.length = 0;
  const access = { preset: "anthropic" as const, baseUrl, apiKey };
  expect(await listModels(access)).toEqual(["m"]);
  const { text } = await generateText({
    model: apiKeyModel({ ...access, providerName: "a", modelId: "m" }),
    prompt: "Salut",
  });
  expect(text).toBe("Bonjour");
  expect(seen.map((request) => request.url)).toEqual([
    "/v1/models?limit=1000",
    "/v1/messages",
  ]);
  expect(seen.map((request) => request.agent)).toEqual(["chagent", "chagent"]);
});
