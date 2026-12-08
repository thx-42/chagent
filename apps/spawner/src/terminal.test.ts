import type { AddressInfo } from "node:net";
import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type WebSocket from "ws";
import { WebSocketServer } from "ws";
import { createLanGuard } from "./lan-guard.ts";
import { createProjectDriver, type ProjectStart } from "./project-driver.ts";
import { openTerminal, resizeTerminal } from "./terminal.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const image = "chagent-terminal-test";
const id = `terminal-${process.pid}`;
const sessionId = `session-${process.pid}`;

function startRequest(): ProjectStart {
  return {
    projectId: id,
    image,
    cpus: 1,
    memoryBytes: 512 * 1024 * 1024,
    pids: 256,
    gvisor: false,
    localNetwork: false,
  };
}

/** A tiny image with the `dev` user, its folders and `bash`, as `chagent-dev` has. */
async function buildImage(docker: Docker): Promise<void> {
  await docker
    .pull("debian:13-slim")
    .then(
      (stream: NodeJS.ReadableStream) =>
        new Promise((done) => docker.modem.followProgress(stream, done)),
    );
  const base = await docker.createContainer({
    name: `${id}-base`,
    Image: "debian:13-slim",
    Cmd: [
      "sh",
      "-c",
      "useradd --uid 1000 --create-home --shell /bin/bash dev" +
        " && mkdir -p /workspace && chown dev:dev /workspace",
    ],
  });
  await base.start();
  await base.wait();
  await base.commit({ repo: image, changes: ['CMD ["sleep", "infinity"]'] });
  await base.remove();
}

function frameText(data: WebSocket.RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString();
  if (Buffer.isBuffer(data)) return data.toString();
  return Buffer.from(new Uint8Array(data)).toString();
}

test("refuses to resize a terminal that is not open", async () => {
  await expect(resizeTerminal("unknown", 80, 24)).rejects.toMatchObject({
    code: "NOT_FOUND",
    message: expect.stringContaining("open a terminal"),
  });
});

/** Real rules are never set by tests: they would change the host's firewall. */
const testLanGuard = createLanGuard(
  () => Promise.resolve(),
  () => undefined,
);

describe.skipIf(!enabled)("terminal, on a real Docker", () => {
  const docker = new Docker();
  const driver = createProjectDriver(docker, testLanGuard, {
    image: "chagent-computer",
    memoryBytes: 1024 ** 3,
    nanoCpus: 1e9,
  });

  beforeAll(async () => {
    await buildImage(docker);
    await driver.start(startRequest());
  }, 300_000);

  afterAll(async () => {
    await driver.remove(id, false);
    await docker.getImage(image).remove({ force: true });
  });

  test("runs a command in the project and can be resized", async () => {
    const wss = new WebSocketServer({ port: 0 });
    await new Promise<void>((resolve) => wss.once("listening", resolve));
    const { port } = wss.address() as AddressInfo;
    const joined = new Promise<WebSocket>((resolve) =>
      wss.once("connection", resolve),
    );
    let socket: WebSocket | undefined;
    try {
      await openTerminal(docker, {
        spawnerUrl: `ws://127.0.0.1:${port}`,
        token: "test-token",
        projectId: id,
        sessionId,
        cols: 80,
        rows: 24,
      });
      socket = await joined;
      const output: string[] = [];
      socket.on("message", (data, isBinary) => {
        if (isBinary) output.push(frameText(data));
      });

      socket.send(Buffer.from("echo hello\n"));
      await vi.waitFor(() =>
        expect(
          output
            .join("")
            .split(/\r\n|\r|\n/)
            .map((line) => line.trim()),
        ).toContain("hello"),
      );
      await expect(resizeTerminal(sessionId, 120, 40)).resolves.toBeUndefined();
    } finally {
      socket?.terminate();
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  });
});
