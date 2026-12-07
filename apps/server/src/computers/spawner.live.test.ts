import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type ServerType, serve } from "@hono/node-server";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createSpawnerLink, type SpawnerLink } from "./link.ts";
import { mountSpawner } from "./spawner-route.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const image = "chagent-link-test";
const computerId = `link-${process.pid}`;
const main = fileURLToPath(
  new URL("../../../spawner/src/main.ts", import.meta.url),
);

function docker(...args: string[]): Promise<void> {
  return new Promise((done, fail) =>
    spawn("docker", args, { stdio: "ignore" }).on("close", (code) =>
      code === 0 ? done() : fail(new Error(`docker ${args[0]} : ${code}`)),
    ),
  );
}

/** A tiny image with the `agent` user the spawner runs commands as. */
async function buildImage(): Promise<void> {
  const base = `${computerId}-base`;
  await docker(
    "run",
    "--name",
    base,
    "debian:13-slim",
    "useradd",
    "-m",
    "agent",
  );
  await docker("commit", "--change", 'CMD ["sleep","infinity"]', base, image);
  await docker("rm", base);
}

function startSpawner(port: number, tokenFile: string): ChildProcess {
  return spawn("node", [main], {
    stdio: "ignore",
    env: {
      ...process.env,
      CHAGENT_SPAWNER_URL: `ws://127.0.0.1:${port}/spawner`,
      CHAGENT_SPAWNER_TOKEN_FILE: tokenFile,
      CHAGENT_COMPUTER_IMAGE: image,
      CHAGENT_COMPUTER_NETWORK: "bridge",
      CHAGENT_COMPUTER_MEMORY_MB: "256",
    },
  });
}

function testLinks(link: SpawnerLink) {
  return {
    of: () => link,
    machineOfToken: (given: string) =>
      given === "t0ken" ? "local" : undefined,
  };
}

/** The real spawner process, driving the real Docker, linked to a real server. */
describe.skipIf(!enabled)("spawner process, on a real Docker", () => {
  const link = createSpawnerLink({});
  let server: ServerType;
  let child: ChildProcess;
  let dir: string;

  beforeAll(async () => {
    await buildImage();
    dir = await mkdtemp(join(tmpdir(), "chagent-spawner-"));
    await writeFile(join(dir, "token"), "t0ken\n");
    const app = new Hono();
    const sockets = mountSpawner(app, { links: testLinks(link) });
    server = serve({ fetch: app.fetch, port: 0 });
    sockets.injectWebSocket(server);
    await new Promise((done) => server.once("listening", done));
    const { port } = server.address() as AddressInfo;
    child = startSpawner(port, join(dir, "token"));
    for (let tries = 0; tries < 100 && !link.connected(); tries += 1) {
      await new Promise((done) => setTimeout(done, 100));
    }
  }, 120_000);

  afterAll(async () => {
    await link.request({
      type: "computer.remove",
      computerId,
      keepFiles: false,
    });
    child.kill();
    server.close();
    await docker("rmi", image);
    await rm(dir, { recursive: true, force: true });
  });

  test("starts a computer, runs a command and writes a file", async () => {
    expect(link.connected()).toBe(true);
    expect(await link.request({ type: "computer.start", computerId })).toEqual({
      state: "running",
    });
    const ran = await link.request({
      type: "exec",
      computerId,
      command: "echo $HOME",
      timeoutMs: 10_000,
    });
    expect(ran).toMatchObject({ stdout: "/home/agent\n", exitCode: 0 });
    await link.request({
      type: "file.write",
      computerId,
      path: "a/b.txt",
      content: "ok",
    });
    expect(
      await link.request({
        type: "file.read",
        computerId,
        path: "a/b.txt",
        maxBytes: 100,
      }),
    ).toEqual({ content: "ok", truncated: false });
  });

  test("reports a missing computer as an error", async () => {
    await expect(
      link.request({
        type: "exec",
        computerId: "absent-1",
        command: "true",
        timeoutMs: 1000,
      }),
    ).rejects.toThrow("does not exist");
  });
});
