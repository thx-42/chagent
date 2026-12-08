import { mkdir, statfs } from "node:fs/promises";
import { arch, cpus, freemem, loadavg, release, totalmem, type } from "node:os";
import type { DockerDriver } from "./docker-driver.ts";
import { DriverError } from "./docker-runtime.ts";
import { createFolderProjects } from "./folder-projects.ts";
import { usageFrom } from "./machine.ts";

type DiskSpace = { bytes: number; freeBytes: number };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The disk the project folders live on; the base is made if it does not exist. */
async function diskSpace(base: string): Promise<DiskSpace> {
  try {
    await mkdir(base, { recursive: true });
    const stats = await statfs(base);
    return {
      bytes: stats.blocks * stats.bsize,
      freeBytes: stats.bavail * stats.bsize,
    };
  } catch (error) {
    throw new DriverError(
      "DOCKER_FAILED",
      `Cannot read the disk at "${base}": ${messageOf(error)}. Check the folder permissions.`,
    );
  }
}

async function needDocker(): Promise<never> {
  throw new DriverError(
    "BAD_REQUEST",
    "Desktop computers need Docker: install Docker on this machine to run them.",
  );
}

async function needTerminal(): Promise<never> {
  throw new DriverError(
    "BAD_REQUEST",
    "The terminal is not available in folder mode yet: a later chagent version opens one.",
  );
}

async function needPortTunnel(): Promise<never> {
  throw new DriverError(
    "BAD_REQUEST",
    "Port tunnels are not available in folder mode yet: a later chagent version opens them.",
  );
}

/** A driver for a computer without Docker: its projects are folders of this machine. */
export function createFolderDriver(base: string): DockerDriver {
  return {
    projects: createFolderProjects(base),
    list: async () => [],
    describe: async () => {
      const disk = await diskSpace(base);
      return {
        os: `${type()} ${release()}`,
        arch: arch(),
        cpus: cpus().length,
        memoryBytes: totalmem(),
        diskBytes: disk.bytes,
        dockerVersion: "",
        gvisor: false,
        lanIsolated: false,
        isolation: "folder",
      };
    },
    usage: async () => {
      const disk = await diskSpace(base);
      return usageFrom({
        load1: loadavg()[0] ?? 0,
        cpus: cpus().length,
        memTotal: totalmem(),
        memFree: freemem(),
        diskBytes: disk.bytes,
        diskFreeBytes: disk.freeBytes,
      });
    },
    start: needDocker,
    stop: needDocker,
    remove: needDocker,
    inspect: needDocker,
    exec: needDocker,
    readFile: needDocker,
    writeFile: needDocker,
    openProcess: needDocker,
    openTerminal: needTerminal,
    openPortTunnel: needPortTunnel,
  };
}
