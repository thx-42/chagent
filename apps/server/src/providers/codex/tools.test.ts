import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import pino from "pino";
import { expect, test } from "vitest";
import { z } from "zod";
import { startAppServer } from "./process.ts";

const completed = `event: response.completed
data: {"type":"response.completed","response":{"id":"r","usage":{"input_tokens":1,"output_tokens":1,"total_tokens":2}}}

`;

const toolList = z.array(
  z.object({
    name: z.string(),
    tools: z.array(z.object({ name: z.string() })),
  }),
);
const sentSchema = z.object({
  input: z.array(z.object({ type: z.string(), tools: z.unknown().optional() })),
});

// The real binary talks to a local stand-in for the model: no credits spent.
test("a GPT model is offered our tools and nothing of Codex's", async () => {
  const home = await mkdtemp(join(tmpdir(), "chagent-codex-"));
  const bodies: string[] = [];
  const model = createServer(async (request, response) => {
    if (request.method !== "POST") return response.writeHead(404).end();
    bodies.push(await text(request));
    response.writeHead(200, { "content-type": "text/event-stream" });
    return response.end(completed);
  });
  await once(model.listen(0, "127.0.0.1"), "listening");
  const address = z.object({ port: z.number() }).parse(model.address());
  let done: () => void = () => undefined;
  const ended = new Promise<void>((resolve) => {
    done = resolve;
  });
  const server = await startAppServer({
    codexHome: home,
    logger: pino({ level: "silent" }),
    args: [
      'model_provider="local"',
      `model_providers.local={name="local",base_url="http://127.0.0.1:${address.port}/v1",wire_api="responses"}`,
    ].flatMap((setting) => ["-c", setting]),
    handlers: {
      onRequest: async () => null,
      onNotification: (method) => {
        if (method === "turn/completed") done();
      },
    },
  });
  try {
    const { thread } = await server.rpc.request(
      "thread/start",
      {
        model: "gpt-6-luna",
        cwd: home,
        developerInstructions: "Instructions de chagent",
        dynamicTools: [
          {
            type: "function",
            name: "show_ui",
            description: "Affiche une interface",
            inputSchema: { type: "object", properties: {} },
          },
        ],
      },
      z.object({ thread: z.object({ id: z.string() }) }),
    );
    await server.rpc.request(
      "turn/start",
      {
        threadId: thread.id,
        input: [{ type: "text", text: "Bonjour", text_elements: [] }],
      },
      z.unknown(),
    );
    await ended;
    const [body = ""] = bodies;
    const offered = sentSchema
      .parse(JSON.parse(body))
      .input.filter((item) => item.type === "additional_tools")
      .flatMap((item) => toolList.parse(item.tools))
      .flatMap((namespace) => namespace.tools.map((tool) => tool.name));
    expect(offered).toEqual(["show_ui"]);
    expect(body).toContain("Instructions de chagent");
    expect(body).not.toContain("You are Codex");
    expect(body).not.toContain("skills_instructions");
  } finally {
    await server.stop();
    model.close();
    await rm(home, { recursive: true, force: true });
  }
}, 60_000);
