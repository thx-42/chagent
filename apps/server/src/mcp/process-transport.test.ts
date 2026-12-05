import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterEach, expect, test } from "vitest";
import { ProcessTransport } from "./process-transport.ts";
import {
  startLocalProcess,
  stopLocalProcesses,
} from "./testing/local-process.ts";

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
  stopLocalProcesses();
  for (const child of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});

test("speaks MCP with a process joined through the relay", async () => {
  const { transport, exited } = startLocalProcess([
    process.execPath,
    echoServer,
  ]);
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
