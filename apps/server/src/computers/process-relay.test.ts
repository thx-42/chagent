import { expect, test } from "vitest";
import { createProcessRelay } from "./process-relay.ts";

function listener() {
  const heard = { out: [] as string[], err: [] as string[], closed: 0 };
  return {
    heard,
    output: (data: Uint8Array<ArrayBuffer>) =>
      void heard.out.push(Buffer.from(data).toString()),
    errorOutput: (text: string) => void heard.err.push(text),
    closed: () => {
      heard.closed += 1;
    },
  };
}

function spawnerEnd() {
  const end = { got: [] as string[], closed: false };
  return {
    end,
    send: (data: Uint8Array<ArrayBuffer>) =>
      void end.got.push(Buffer.from(data).toString()),
    close: () => {
      end.closed = true;
    },
  };
}

const bytes = (text: string) => new Uint8Array(Buffer.from(text));

test("joins the spawner and passes output, errors and input", async () => {
  const relay = createProcessRelay();
  const server = listener();
  const spawner = spawnerEnd();
  const { sessionId, joined } = relay.open(server);
  expect(relay.join(sessionId, spawner)).toBe(true);
  const input = await joined;
  input.write(bytes('{"jsonrpc":"2.0"}\n'));
  relay.fromSpawner(sessionId, bytes('{"id":1}\n'));
  relay.fromSpawnerText(sessionId, "warming up");
  expect(spawner.end.got).toEqual(['{"jsonrpc":"2.0"}\n']);
  expect(server.heard.out).toEqual(['{"id":1}\n']);
  expect(server.heard.err).toEqual(["warming up"]);
});

test("closing the input ends the session once, on both sides", async () => {
  const relay = createProcessRelay();
  const server = listener();
  const spawner = spawnerEnd();
  const { sessionId, joined } = relay.open(server);
  relay.join(sessionId, spawner);
  (await joined).close();
  relay.end(sessionId);
  expect(spawner.end.closed).toBe(true);
  expect(server.heard.closed).toBe(1);
  expect(relay.join(sessionId, spawnerEnd())).toBe(false);
});

test("a session nobody joins fails with a clear error", async () => {
  const relay = createProcessRelay(20);
  const server = listener();
  const { joined } = relay.open(server);
  await expect(joined).rejects.toMatchObject({ code: "COMPUTER_TIMEOUT" });
  expect(server.heard.closed).toBe(1);
});
