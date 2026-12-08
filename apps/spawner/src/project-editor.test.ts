import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createLanGuard } from "./lan-guard.ts";
import { createProjectDriver } from "./project-driver.ts";

const enabled = process.env.CHAGENT_TEST_DOCKER === "1";
const id = `editor-${process.pid}`;

/** Real rules are never set by tests: they would change the host's firewall. */
const testLanGuard = createLanGuard(
  () => Promise.resolve(),
  () => undefined,
);

describe.skipIf(!enabled)("project editor, on a real Docker", () => {
  const docker = new Docker();
  const driver = createProjectDriver(docker, testLanGuard);

  beforeAll(async () => {
    await driver.start({
      projectId: id,
      image: "chagent-dev",
      cpus: 1,
      memoryBytes: 1024 ** 3,
      pids: 512,
      gvisor: false,
      localNetwork: false,
    });
  }, 60_000);

  afterAll(async () => {
    await driver.remove(id, false);
  });

  test("starts code-server once, with Dark Modern, on the loopback only", async () => {
    await driver.startEditor({ projectId: id, locale: "en" });
    await driver.startEditor({ projectId: id, locale: "en" });
    const check = await driver.exec({
      projectId: id,
      command:
        // The bracket keeps pgrep from counting its own command line.
        "pgrep -c -f '[-]-bind-addr 127.0.0.1:13337' ; " +
        "grep -o 'Default Dark Modern' ~/.local/share/code-server/User/settings.json ; " +
        "curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:13337/",
      timeoutMs: 10_000,
    });
    const [processes, theme, status] = check.stdout.trim().split("\n");
    expect(processes).toBe("1");
    expect(theme).toBe("Default Dark Modern");
    expect(status).toMatch(/^(200|302)$/);
  }, 150_000);
});
