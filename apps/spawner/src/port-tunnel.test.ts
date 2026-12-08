import type { AddressInfo } from "node:net";
import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type WebSocket from "ws";
import { WebSocketServer } from "ws";
import { createLanGuard } from "./lan-guard.ts";
import { openPortTunnel } from "./port-tunnel.ts";
import { createProjectDriver } from "./project-driver.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const id = `tunnel-${process.pid}`;

/** Real rules are never set by tests: they would change the host's firewall. */
const testLanGuard = createLanGuard(
  () => Promise.resolve(),
  () => undefined,
);

function bytesOf(data: WebSocket.RawData): Buffer {
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.isBuffer(data) ? data : Buffer.from(new Uint8Array(data));
}

test("refuses a project that is not running", async () => {
  await expect(
    openPortTunnel(new Docker({ socketPath: "/nonexistent.sock" }), {
      spawnerUrl: "ws://127.0.0.1:1",
      token: "t",
      projectId: "missing",
      port: 5173,
      sessionId: "s",
    }),
  ).rejects.toThrow();
});

describe.skipIf(!enabled)("port tunnel, on a real Docker", () => {
  const docker = new Docker();
  const driver = createProjectDriver(docker, testLanGuard);

  beforeAll(async () => {
    await driver.start({
      projectId: id,
      image: "chagent-dev",
      cpus: 1,
      memoryBytes: 512 * 1024 * 1024,
      pids: 256,
      gvisor: false,
      localNetwork: false,
    });
    // A dev server that, like Vite, only listens on the project's loopback.
    await driver.exec({
      projectId: id,
      command:
        "setsid python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &",
      timeoutMs: 10_000,
    });
    await driver.exec({
      projectId: id,
      command:
        "for i in $(seq 50); do curl -sf 127.0.0.1:8000 >/dev/null && exit 0; sleep 0.2; done; exit 1",
      timeoutMs: 20_000,
    });
  }, 300_000);

  afterAll(async () => {
    await driver.remove(id, false);
  });

  test("reaches a port that listens on the project's loopback", async () => {
    const wss = new WebSocketServer({ port: 0 });
    await new Promise<void>((resolve) => wss.once("listening", resolve));
    const { port } = wss.address() as AddressInfo;
    const joined = new Promise<WebSocket>((resolve) =>
      wss.once("connection", resolve),
    );
    try {
      await openPortTunnel(docker, {
        spawnerUrl: `ws://127.0.0.1:${port}`,
        token: "test-token",
        projectId: id,
        port: 8000,
        sessionId: "s1",
      });
      const socket = await joined;
      const received: Buffer[] = [];
      socket.on("message", (data) => received.push(bytesOf(data)));
      socket.send(Buffer.from("GET / HTTP/1.0\r\n\r\n"));
      await vi.waitFor(
        () =>
          expect(Buffer.concat(received).toString()).toMatch(/^HTTP\/1\.0 200/),
        { timeout: 10_000 },
      );
    } finally {
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  }, 30_000);
});
