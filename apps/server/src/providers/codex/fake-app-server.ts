// A stand-in for `codex app-server` in tests: same JSON-RPC on stdio, turns
// played from CODEX_HOME/fake-script.json, every message logged to
// CODEX_HOME/fake-log.jsonl.
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";

const home = z.string().parse(process.env.CODEX_HOME);
const step = z.union([
  z.object({ say: z.string() }),
  z.object({ tool: z.string(), arguments: z.unknown() }),
  z.object({ edit: z.literal(true) }),
  z.object({ quota: z.literal(true) }),
  z.object({ hang: z.literal(true) }),
]);
type Step = z.infer<typeof step>;

const message = z.object({
  id: z.number().optional(),
  method: z.string().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  result: z.unknown().optional(),
});

let nextId = 1000;
const waiting = new Map<number, (result: unknown) => void>();
const interrupts = new Map<string, () => void>();

function send(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

function ask(method: string, params: unknown): Promise<unknown> {
  const id = nextId++;
  send({ id, method, params });
  return new Promise((resolve) => waiting.set(id, resolve));
}

function script(): Step[] {
  const raw: unknown = JSON.parse(
    readFileSync(join(home, "fake-script.json"), "utf8"),
  );
  return z.array(step).parse(raw);
}

async function play(threadId: string, turnId: string): Promise<void> {
  const about = { threadId, turnId };
  const end = (status: string, error: unknown = null) =>
    send({
      method: "turn/completed",
      params: { threadId, turn: { id: turnId, status, error, items: [] } },
    });
  for (const [index, current] of script().entries()) {
    if ("say" in current) {
      send({
        method: "item/agentMessage/delta",
        params: { ...about, itemId: `m${index}`, delta: current.say },
      });
    } else if ("tool" in current) {
      await ask("item/tool/call", {
        ...about,
        callId: `c${index}`,
        namespace: null,
        tool: current.tool,
        arguments: current.arguments,
      });
    } else if ("edit" in current) {
      await ask("item/fileChange/requestApproval", {
        ...about,
        itemId: `e${index}`,
      });
    } else if ("quota" in current) {
      return end("failed", {
        message: "usage limit",
        codexErrorInfo: "usageLimitExceeded",
      });
    } else {
      await new Promise<void>((resolve) => interrupts.set(threadId, resolve));
      return end("interrupted");
    }
  }
  send({
    method: "thread/tokenUsage/updated",
    params: {
      ...about,
      tokenUsage: { last: { inputTokens: 10, outputTokens: 4 } },
    },
  });
  end("completed");
}

function handle(
  id: number,
  method: string,
  params: Record<string, unknown>,
): void {
  const threadId = String(params.threadId ?? "");
  if (method === "initialize") {
    send({
      id,
      result: { userAgent: "fake", codexHome: home, platformOs: "test" },
    });
  } else if (method === "thread/start") {
    send({ id, result: { thread: { id: `th-${id}` } } });
  } else if (method === "thread/resume") {
    if (threadId.startsWith("th-"))
      send({ id, result: { thread: { id: threadId } } });
    else send({ id, error: { code: -1, message: "no such thread" } });
  } else if (method === "turn/start") {
    send({ id, result: { turn: { id: `tu-${id}` } } });
    void play(threadId, `tu-${id}`);
  } else if (method === "turn/interrupt") {
    send({ id, result: {} });
    interrupts.get(threadId)?.();
  } else {
    send({ id, error: { code: -1, message: `unknown ${method}` } });
  }
}

createInterface({ input: process.stdin }).on("line", (line) => {
  appendFileSync(join(home, "fake-log.jsonl"), `${line}\n`);
  const parsed = message.parse(JSON.parse(line));
  if (parsed.method && parsed.id !== undefined) {
    handle(parsed.id, parsed.method, parsed.params ?? {});
  } else if (parsed.id !== undefined) {
    waiting.get(parsed.id)?.(parsed.result);
  }
});
