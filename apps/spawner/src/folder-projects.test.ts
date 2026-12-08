import { access, mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { MAX_OUTPUT_BYTES } from "./docker-runtime.ts";
import { projectFolder } from "./folder-paths.ts";
import { createFolderProjects } from "./folder-projects.ts";
import type { ProjectStart } from "./project-driver.ts";

const projectId = "test-project";

let base: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "chagent-folder-projects-"));
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

function startRequest(overrides: Partial<ProjectStart> = {}): ProjectStart {
  return {
    projectId,
    image: "ignored",
    cpus: 1,
    memoryBytes: 512 * 1024 * 1024,
    pids: 128,
    gvisor: false,
    localNetwork: false,
    ...overrides,
  };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

describe("folder project state", () => {
  test("starts a project and another driver reads its state", async () => {
    const driver = createFolderProjects(base);
    expect(await driver.start(startRequest())).toEqual({ state: "running" });
    expect(await exists(projectFolder(base, projectId))).toBe(true);
    expect(await driver.inspect(projectId)).toEqual({ state: "running" });

    const second = createFolderProjects(base);
    expect(await second.inspect(projectId)).toEqual({ state: "running" });
  });

  test("refuses an unknown project", async () => {
    const driver = createFolderProjects(base);
    await expect(driver.inspect("unknown")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("folder project commands", () => {
  test("runs a command from the project folder and from a subfolder", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest());
    const folder = await realpath(projectFolder(base, projectId));

    const here = await driver.exec({
      projectId,
      command: "pwd",
      timeoutMs: 5000,
    });
    expect(here.stdout.trim()).toBe(folder);

    const sub = join(folder, "sub");
    await mkdir(sub);
    const there = await driver.exec({
      projectId,
      command: "pwd",
      cwd: "/workspace/sub",
      timeoutMs: 5000,
    });
    expect(there.stdout.trim()).toBe(sub);
  });

  test("gives the commands the variables of project.start", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest({ env: { FOO: "bar" } }));
    const result = await driver.exec({
      projectId,
      command: 'echo "$FOO"',
      timeoutMs: 5000,
    });
    expect(result.stdout.trim()).toBe("bar");
  });

  test("stops a command at its timeout", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest());
    const startedAt = performance.now();
    const result = await driver.exec({
      projectId,
      command: "sleep 30",
      timeoutMs: 1000,
    });
    expect(result.timedOut).toBe(true);
    expect(performance.now() - startedAt).toBeLessThan(5000);
  });

  test("bounds a huge output", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest());
    const result = await driver.exec({
      projectId,
      command: "yes a | head -c 200000",
      timeoutMs: 10_000,
    });
    expect(result.truncated).toBe(true);
    expect(Buffer.byteLength(result.stdout, "utf8")).toBe(MAX_OUTPUT_BYTES);
  });
});

describe("folder project files", () => {
  test("writes and reads files, cutting at maxBytes", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest());
    expect(
      await driver.writeFile({
        projectId,
        path: "src/hello.txt",
        content: "hello",
      }),
    ).toEqual({ bytes: 5 });
    expect(
      await driver.readFile({
        projectId,
        path: "src/hello.txt",
        maxBytes: 100,
      }),
    ).toEqual({ content: "hello", truncated: false });
    expect(
      await driver.readFile({
        projectId,
        path: "src/hello.txt",
        maxBytes: 2,
      }),
    ).toEqual({ content: "he", truncated: true });
  });

  test("refuses to read a missing file", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest());
    await expect(
      driver.readFile({ projectId, path: "missing.txt", maxBytes: 10 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("folder project lifecycle", () => {
  test("refuses exec on a stopped project", async () => {
    const driver = createFolderProjects(base);
    await driver.start(startRequest());
    expect(await driver.stop(projectId)).toEqual({ state: "stopped" });
    expect((await driver.inspect(projectId)).state).toBe("stopped");
    await expect(
      driver.exec({ projectId, command: "true", timeoutMs: 5000 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  test("removes the folder unless keepFiles", async () => {
    const driver = createFolderProjects(base);
    const folder = projectFolder(base, projectId);
    await driver.start(startRequest());

    expect(await driver.remove(projectId, true)).toEqual({ state: "absent" });
    expect(await exists(folder)).toBe(true);

    expect(await driver.remove(projectId, false)).toEqual({ state: "absent" });
    expect(await exists(folder)).toBe(false);
    await expect(driver.inspect(projectId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
