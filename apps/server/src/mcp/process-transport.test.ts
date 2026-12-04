import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterEach, expect, test } from "vitest";
import { createProcessRelay } from "../computers/process-relay.ts";
import { ProcessTransport } from "./process-transport.ts";

const echoServer = fileURLToPath(
  new URL("./testing/echo-server.ts", import.meta.url),
);

const children: ChildProcessWithoutNullStreams[] = [];

function startProcess(command: string, args: string[]) {
  const child = spawn(process.execPath, [command, ...args], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  children.push(child);
  return child;
}

afterEach(() => {
  for (const child of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});

test("speaks MCP with a process joined through the relay", async () => {
  const relay = createProcessRelay();
  const child = startProcess(echoServer, []);
  const exited = new Promise<number | null>((done) =>
    child.once("exit", (code) => done(code)),
  );
  const transport = new ProcessTransport((listener) => {
    const { sessionId, joined } = relay.open(listener);
    child.stdout.on("data", (chunk: Buffer) =>
      relay.fromSpawner(sessionId, new Uint8Array(chunk)),
    );
    child.stderr.on("data", (chunk: Buffer) =>
      relay.fromSpawnerText(sessionId, chunk.toString()),
    );
    child.once("exit", () => relay.end(sessionId));
    relay.join(sessionId, {
      send: (bytes) => child.stdin.write(bytes),
      close: () => child.stdin.end(),
    });
    return joined;
  });
  const client = new Client({ name: "chagent", version: "0.0.0" });
  await client.connect(transport);

  const { tools } = await client.listTools();
  const echo = tools.find((tool) => tool.name === "echo");
  expect(echo?.annotations?.readOnlyHint).toBe(true);

  const result = await client.callTool({
    name: "echo",
    arguments: { text: "bonjour" },
  });
  expect(result.content).toEqual([{ type: "text", text: "bonjour" }]);

  await client.close();
  await expect(exited).resolves.toBe(0);
});

test("keeps the stderr tail and reports the close once", async () => {
  const transport = new ProcessTransport(async (listener) => {
    const child = startProcess("-e", [
      "console.error('boom'); process.exit(1)",
    ]);
    child.stderr.on("data", (chunk: Buffer) =>
      listener.errorOutput(chunk.toString()),
    );
    child.once("close", () => listener.closed());
    return { write: () => {}, close: () => child.stdin.end() };
  });
  let closes = 0;
  const closed = new Promise<void>((done) => {
    transport.onclose = () => {
      closes += 1;
      done();
    };
  });

  await transport.start();
  await closed;
  await new Promise((done) => setTimeout(done, 50));

  expect(transport.errorTail).toContain("boom");
  expect(closes).toBe(1);
});
