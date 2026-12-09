import { MessageChannel } from "node:worker_threads";
import type { SpawnerRequest } from "@chagent/shared";
import { afterAll, afterEach, expect, test } from "vitest";
import { dispatch, type Handlers, type Openers } from "./dispatch.ts";
import type { DockerDriver } from "./docker-driver.ts";
import { noGitBridges } from "./folder-git.ts";
import { hostBridgeOver, type ParentPort } from "./host-bridge.ts";

const channel = new MessageChannel();

afterAll(() => {
  channel.port1.close();
});

afterEach(() => {
  channel.port1.removeAllListeners();
  channel.port2.removeAllListeners();
});

/** chagent-node's side of a real message channel, shaped like Electron's parentPort. */
function childPort(): ParentPort {
  return {
    postMessage: (message) => channel.port1.postMessage(message),
    on: (_event, listener) =>
      channel.port1.on("message", (data: unknown) => listener({ data })),
  };
}

/** The Mac app's side: answers each request as `answer` says. */
function app(answer: (request: { id: string; type: string }) => unknown) {
  channel.port2.on(
    "message",
    (message: { hostRequest: { id: string; type: string } }) => {
      channel.port2.postMessage({ hostReply: answer(message.hostRequest) });
    },
  );
}

const handlers = (host?: Handlers["host"]): Handlers => ({
  driver: {} as DockerDriver,
  openers: {} as Openers,
  git: noGitBridges,
  host,
});

const screenshot: SpawnerRequest = {
  id: "r1",
  type: "host.screenshot",
  sessionId: "s1",
};

test("a screen request goes to the Mac app and its answer comes back", async () => {
  app((request) => ({
    id: request.id,
    ok: true,
    result: { png: "iVBOR", width: 1280, height: 800 },
  }));
  const reply = await dispatch(
    handlers(hostBridgeOver(childPort())),
    screenshot,
  );
  expect(reply).toEqual({
    id: "r1",
    ok: true,
    result: { png: "iVBOR", width: 1280, height: 800 },
  });
});

test("a session the person stopped answers REFUSED", async () => {
  app((request) => ({
    id: request.id,
    ok: false,
    code: "REFUSED",
    message: "The person stopped the screen session.",
  }));
  const reply = await dispatch(
    handlers(hostBridgeOver(childPort())),
    screenshot,
  );
  expect(reply).toMatchObject({ ok: false, error: { code: "REFUSED" } });
});

test("outside the Mac app there is no screen to share", async () => {
  const reply = await dispatch(handlers(), screenshot);
  expect(reply).toMatchObject({ ok: false, error: { code: "BAD_REQUEST" } });
});
