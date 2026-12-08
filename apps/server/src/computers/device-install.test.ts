import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { deviceInstallRoutes, deviceInstallScript } from "./device-install.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "chagent-install-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

test("the script names this server, pins Node by checksum and leaves no placeholder", () => {
  const script = deviceInstallScript("https://chagent.example");
  expect(script).toContain("SERVER='https://chagent.example'");
  expect(script).toMatch(/NODE_VERSION='22\.\d+\.\d+'/);
  expect(script).toMatch(/sha='[0-9a-f]{64}'/);
  expect(script).not.toMatch(/__[A-Z0-9_]+__/);
});

test("the script is valid POSIX shell and refuses to run without a code", async () => {
  const path = join(dir, "install.sh");
  await writeFile(path, deviceInstallScript("https://chagent.example"));
  expect(spawnSync("sh", ["-n", path]).status).toBe(0);
  const run = spawnSync("sh", [path], { env: { ...process.env, HOME: dir } });
  expect(run.status).toBe(2);
  expect(run.stderr.toString()).toContain("Missing code");
});

test("the routes serve the script and the bundle, and say how to build a missing bundle", async () => {
  const bundlePath = join(dir, "chagent-node.mjs");
  await writeFile(bundlePath, "export const node = 1;\n");
  const app = deviceInstallRoutes({
    origin: "https://chagent.example",
    bundlePath,
  });

  const script = await app.request("/spawner/install.sh");
  expect(script.status).toBe(200);
  expect(await script.text()).toContain("https://chagent.example");

  const bundle = await app.request("/spawner/chagent-node.mjs");
  expect(await bundle.text()).toBe("export const node = 1;\n");

  const missing = deviceInstallRoutes({
    origin: "https://chagent.example",
    bundlePath: join(dir, "absent.mjs"),
  });
  const response = await missing.request("/spawner/chagent-node.mjs");
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ code: "NODE_BUNDLE_MISSING" });
});
