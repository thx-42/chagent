import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createLanGuard } from "./lan-guard.ts";
import { createProjectDriver, type ProjectStart } from "./project-driver.ts";
import {
  execInProject,
  readProjectFile,
  writeProjectFile,
} from "./project-files.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const image = "chagent-project-files-test";
const id = `files-${process.pid}`;

function startRequest(): ProjectStart {
  return {
    projectId: id,
    image,
    cpus: 1.5,
    memoryBytes: 512 * 1024 * 1024,
    pids: 256,
    gvisor: false,
    localNetwork: false,
  };
}

/** A tiny image with the `dev` user and /workspace, as `chagent-dev` has. */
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

/** Real rules are never set by tests: they would change the host's firewall. */
const testLanGuard = createLanGuard(
  () => Promise.resolve(),
  () => undefined,
);

describe.skipIf(!enabled)("project files, on a real Docker", () => {
  const docker = new Docker();
  const driver = createProjectDriver(docker, testLanGuard, {
    image: "chagent-computer",
    memoryBytes: 1024 ** 3,
    nanoCpus: 1e9,
  });

  beforeAll(async () => {
    await buildImage(docker);
    await driver.start(startRequest());
  }, 180_000);

  afterAll(async () => {
    await driver.remove(id, false);
    await docker.getImage(image).remove({ force: true });
  });

  test("writes then reads a file, and runs commands in /workspace", async () => {
    await writeProjectFile(docker, {
      projectId: id,
      path: "notes/hello.txt",
      content: "bonjour",
    });

    expect(
      await readProjectFile(docker, {
        projectId: id,
        path: "notes/hello.txt",
        maxBytes: 100,
      }),
    ).toEqual({ content: "bonjour", truncated: false });

    const pwd = await execInProject(docker, {
      projectId: id,
      command: "pwd",
      timeoutMs: 10_000,
    });
    expect(pwd.exitCode).toBe(0);
    expect(pwd.stdout.trim()).toBe("/workspace");

    const user = await execInProject(docker, {
      projectId: id,
      command: "id -un",
      timeoutMs: 10_000,
    });
    expect(user.stdout.trim()).toBe("dev");
  });
});
