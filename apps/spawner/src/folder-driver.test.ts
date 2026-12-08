import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { DriverError } from "./docker-runtime.ts";
import { createFolderDriver } from "./folder-driver.ts";

let base: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "chagent-folder-driver-"));
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

describe("folder driver", () => {
  test("describes a folder machine", async () => {
    const driver = createFolderDriver(base);
    const description = await driver.describe();
    expect(description).toMatchObject({
      isolation: "folder",
      gvisor: false,
      dockerVersion: "",
    });
    expect(description.cpus).toBeGreaterThan(0);
    expect(description.diskBytes).toBeGreaterThan(0);
    expect(await driver.list()).toEqual([]);
  });

  test("reports what the machine uses", async () => {
    const usage = await createFolderDriver(base).usage();
    expect(usage.cpuPercent).toBeGreaterThanOrEqual(0);
    expect(usage.memoryUsedBytes).toBeGreaterThanOrEqual(0);
    expect(usage.diskUsedBytes).toBeGreaterThanOrEqual(0);
  });

  test("refuses a desktop computer", async () => {
    const driver = createFolderDriver(base);
    await expect(driver.start("desk-1")).rejects.toBeInstanceOf(DriverError);
    await expect(driver.start("desk-1")).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});
