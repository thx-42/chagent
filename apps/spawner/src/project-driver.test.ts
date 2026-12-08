import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createLanGuard } from "./lan-guard.ts";
import {
  createProjectDriver,
  type ProjectStart,
  projectContainerConfig,
} from "./project-driver.ts";
import { ENV_LABEL, envChanged } from "./project-env.ts";
import {
  projectHomeVolume,
  projectNetwork,
  projectWorkspaceVolume,
} from "./project-names.ts";
import { projectBridgeName, projectNetworkConfig } from "./project-network.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const image = "chagent-project-test";
const id = `test-${process.pid}`;

function startRequest(overrides: Partial<ProjectStart> = {}): ProjectStart {
  return {
    projectId: id,
    image,
    cpus: 1.5,
    memoryBytes: 512 * 1024 * 1024,
    pids: 256,
    gvisor: false,
    localNetwork: false,
    ...overrides,
  };
}

/** A tiny image with the `dev` user and its folders, as `chagent-dev` has. */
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

async function exists(ok: () => Promise<unknown>): Promise<boolean> {
  try {
    await ok();
    return true;
  } catch {
    return false;
  }
}

describe("projectContainerConfig", () => {
  test("gives the project its two volumes, network and resources", () => {
    const config = projectContainerConfig(id, startRequest());
    expect(config).toEqual({
      name: `chagent-project-${id}`,
      Image: image,
      User: "dev",
      WorkingDir: "/workspace",
      Labels: { "chagent.project": id },
      HostConfig: {
        Binds: [
          `chagent-project-${id}-workspace:/workspace`,
          `chagent-project-${id}-home:/home/dev`,
        ],
        NetworkMode: `chagent-project-${id}`,
        Memory: 512 * 1024 * 1024,
        NanoCpus: 1_500_000_000,
        PidsLimit: 256,
        SecurityOpt: ["no-new-privileges"],
        CapDrop: ["ALL"],
        RestartPolicy: { Name: "no" },
      },
    });
    expect(config.HostConfig?.Privileged).toBeUndefined();
  });

  test("passes the variables as Env, with their fingerprint as a label", () => {
    const env = { STRIPE_KEY: "sk_test_1", DATABASE_URL: "postgres://db" };
    const config = projectContainerConfig(id, startRequest({ env }));
    expect(config.Env).toEqual([
      "STRIPE_KEY=sk_test_1",
      "DATABASE_URL=postgres://db",
    ]);
    const label = config.Labels?.[ENV_LABEL] ?? "";
    expect(label).toMatch(/^[0-9a-f]{64}$/);
    expect(label).not.toContain("sk_test_1");

    const made = { Config: { Labels: config.Labels ?? {} } };
    const reordered = {
      DATABASE_URL: "postgres://db",
      STRIPE_KEY: "sk_test_1",
    };
    expect(envChanged(made, reordered)).toBe(false);
    expect(envChanged(made, { ...env, STRIPE_KEY: "sk_test_2" })).toBe(true);
    expect(envChanged(made, {})).toBe(true);
    // Nobody started it (idle stop, an agent): the container keeps its own.
    expect(envChanged(made, undefined)).toBe(false);
    const older = { Config: { Labels: { "chagent.project": id } } };
    expect(envChanged(older, {})).toBe(false);
  });

  test("asks for gVisor only when the project wants it", () => {
    expect(
      projectContainerConfig(id, startRequest({ gvisor: true })).HostConfig
        ?.Runtime,
    ).toBe("runsc");
    expect(
      projectContainerConfig(id, startRequest()).HostConfig?.Runtime,
    ).toBeUndefined();
  });

  test("refuses a project id Docker could not name safely", () => {
    expect(() => projectContainerConfig("Bad_ID", startRequest())).toThrow(
      /Invalid project/,
    );
  });
});

/** Real rules are never set by tests: they would change the host's firewall. */
const testLanGuard = createLanGuard(
  () => Promise.resolve(),
  () => undefined,
);

describe.skipIf(!enabled)("project driver, on a real Docker", () => {
  const docker = new Docker();
  const driver = createProjectDriver(docker, testLanGuard, {
    image: "chagent-computer",
    memoryBytes: 1024 ** 3,
    nanoCpus: 1e9,
  });

  beforeAll(() => buildImage(docker), 180_000);
  afterAll(async () => {
    await driver.remove(id, false);
    await docker.getImage(image).remove({ force: true });
  });

  test("starts, inspects, stops and removes an environment", async () => {
    expect(await driver.start(startRequest())).toEqual({ state: "running" });
    expect(await driver.inspect(id)).toMatchObject({
      state: "running",
      memoryBytes: 512 * 1024 * 1024,
    });
    expect(
      await exists(() =>
        docker.getVolume(projectWorkspaceVolume(id)).inspect(),
      ),
    ).toBe(true);

    expect(await driver.stop(id)).toEqual({ state: "stopped" });
    expect((await driver.inspect(id)).state).toBe("stopped");

    expect(await driver.remove(id, false)).toEqual({ state: "absent" });
    expect(
      await exists(() =>
        docker.getVolume(projectWorkspaceVolume(id)).inspect(),
      ),
    ).toBe(false);
    expect(
      await exists(() => docker.getVolume(projectHomeVolume(id)).inspect()),
    ).toBe(false);
    expect(
      await exists(() => docker.getNetwork(projectNetwork(id)).inspect()),
    ).toBe(false);
  });

  test("makes the container again when its variables change", async () => {
    const container = docker.getContainer(`chagent-project-${id}`);
    await driver.start(startRequest({ env: { API_KEY: "one" } }));
    const first = await container.inspect();
    await driver.start(startRequest({ env: { API_KEY: "one" } }));
    await driver.start(startRequest());
    expect((await container.inspect()).Id).toBe(first.Id);

    await driver.start(startRequest({ env: { API_KEY: "two" } }));

    const second = await container.inspect();
    expect(second.Id).not.toBe(first.Id);
    expect(second.Config.Env).toContain("API_KEY=two");
    await driver.remove(id, false);
  });
});

describe("project network", () => {
  test("names the bridge chp… when the local network is cut, chl… when open", () => {
    const cut = projectBridgeName(id, false);
    const open = projectBridgeName(id, true);
    expect(cut).toMatch(/^chp[0-9a-f]{12}$/);
    expect(open).toMatch(/^chl[0-9a-f]{12}$/);
    expect(cut.slice(3)).toBe(open.slice(3));
    expect(projectBridgeName(id, false)).toBe(cut);
    expect(projectBridgeName("other", false)).not.toBe(cut);
    expect(projectBridgeName("a".repeat(64), true).length).toBeLessThanOrEqual(
      15,
    );
  });

  test("creates the network with the bridge its switch asks for", () => {
    expect(projectNetworkConfig(id, false)).toEqual({
      Name: `chagent-project-${id}`,
      Driver: "bridge",
      Labels: { "chagent.project": id },
      CheckDuplicate: true,
      Options: {
        "com.docker.network.bridge.name": projectBridgeName(id, false),
      },
    });
  });
});
