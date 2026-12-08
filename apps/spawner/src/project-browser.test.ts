import type Docker from "dockerode";
import type { ContainerCreateOptions } from "dockerode";
import { expect, test } from "vitest";
import { createLanGuard } from "./lan-guard.ts";
import { startBrowser } from "./project-browser.ts";
import { createProjectDriver } from "./project-driver.ts";

const id = "kumo";
const project = "chagent-project-kumo";
const browser = "chagent-project-kumo-browser";
const options = {
  image: "chagent-computer",
  memoryBytes: 1024 ** 3,
  nanoCpus: 1e9,
};

/** Docker as far as containers go: what exists, what runs, what was done. */
function fakeDocker(existing: string[], running: string[]) {
  const state = {
    existing: new Set(existing),
    running: new Set(running),
    created: [] as ContainerCreateOptions[],
    calls: [] as string[],
  };
  const missing = () =>
    Object.assign(new Error("no such container"), { statusCode: 404 });
  const container = (name: string) => ({
    inspect: async () => {
      if (!state.existing.has(name)) throw missing();
      const up = state.running.has(name);
      return { State: { Running: up, Status: up ? "running" : "exited" } };
    },
    start: async () => {
      state.running.add(name);
      state.calls.push(`start ${name}`);
    },
    stop: async () => {
      state.running.delete(name);
      state.calls.push(`stop ${name}`);
    },
    remove: async () => {
      if (!state.existing.delete(name)) throw missing();
      state.running.delete(name);
      state.calls.push(`remove ${name}`);
    },
  });
  const docker = {
    getContainer: container,
    createContainer: async (config: ContainerCreateOptions) => {
      state.created.push(config);
      state.existing.add(config.name ?? "");
      return container(config.name ?? "");
    },
  } as unknown as Docker;
  return { docker, state };
}

test("starts the browser in the network namespace of the running project", async () => {
  const { docker, state } = fakeDocker([project], [project]);

  expect(await startBrowser(docker, options, id)).toEqual({
    state: "running",
  });

  expect(state.created).toEqual([
    expect.objectContaining({
      name: browser,
      Image: "chagent-computer",
      Labels: { "chagent.project-browser": id },
      HostConfig: expect.objectContaining({
        NetworkMode: `container:${project}`,
        Memory: 1024 ** 3,
      }),
    }),
  ]);
  expect(state.calls).toEqual([`start ${browser}`]);
});

test("refuses to start the browser of a stopped project", async () => {
  const { docker, state } = fakeDocker([project], []);

  await expect(startBrowser(docker, options, id)).rejects.toMatchObject({
    code: "NOT_FOUND",
    message: expect.stringContaining("is not running"),
  });
  expect(state.created).toEqual([]);
});

test("stopping the project removes its browser first", async () => {
  const { docker, state } = fakeDocker([project, browser], [project, browser]);
  const driver = createProjectDriver(
    docker,
    createLanGuard(
      () => Promise.resolve(),
      () => undefined,
    ),
    options,
  );

  expect(await driver.stop(id)).toEqual({ state: "stopped" });

  expect(state.calls).toEqual([`remove ${browser}`, `stop ${project}`]);
});
