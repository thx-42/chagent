import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createDockerDriver } from "./docker-driver.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const image = "chagent-spawner-test";
const id = `test-${process.pid}`;

/** A tiny image with the `agent` user the driver runs commands as. */
async function buildImage(docker: Docker): Promise<void> {
  const base = docker.getContainer(`${id}-base`);
  await docker
    .pull("debian:13-slim")
    .then(
      (stream: NodeJS.ReadableStream) =>
        new Promise((done) => docker.modem.followProgress(stream, done)),
    );
  await docker.createContainer({
    name: `${id}-base`,
    Image: "debian:13-slim",
    Cmd: ["useradd", "--create-home", "agent"],
  });
  await base.start();
  await base.wait();
  await base.commit({ repo: image, changes: ['CMD ["sleep", "infinity"]'] });
  await base.remove();
}

describe.skipIf(!enabled)("docker driver, on a real Docker", () => {
  const docker = new Docker();
  const driver = createDockerDriver(docker, {
    image,
    network: "bridge",
    memoryBytes: 256 * 1024 * 1024,
    nanoCpus: 500_000_000,
  });

  beforeAll(buildImage.bind(null, docker), 180_000);
  afterAll(async () => {
    await driver.remove(id, false);
    await docker.getImage(image).remove({ force: true });
  });

  test("starts a computer and lists it", async () => {
    expect(await driver.start(id)).toEqual({ state: "running" });
    expect(await driver.list()).toContainEqual({
      computerId: id,
      state: "running",
    });
  });

  test("runs a command as the agent, with its output and exit code", async () => {
    const result = await driver.exec({
      computerId: id,
      command: "whoami; echo err >&2; exit 3",
      timeoutMs: 10_000,
    });
    expect(result).toMatchObject({
      stdout: "agent\n",
      stderr: "err\n",
      exitCode: 3,
      timedOut: false,
    });
  });

  test("stops a command past its time", async () => {
    const result = await driver.exec({
      computerId: id,
      command: "sleep 5",
      timeoutMs: 1000,
    });
    expect(result.timedOut).toBe(true);
  });

  test("writes then reads files, cut at the limit", async () => {
    await driver.writeFile({
      computerId: id,
      path: "notes/a.txt",
      content: "abcd",
    });
    expect(
      await driver.readFile({
        computerId: id,
        path: "notes/a.txt",
        maxBytes: 9,
      }),
    ).toEqual({ content: "abcd", truncated: false });
    expect(
      await driver.readFile({
        computerId: id,
        path: "notes/a.txt",
        maxBytes: 2,
      }),
    ).toEqual({ content: "ab", truncated: true });
  });

  test("removes the computer and its files", async () => {
    await driver.remove(id, false);
    const ids = (await driver.list()).map((entry) => entry.computerId);
    expect(ids).not.toContain(id);
  });
});
