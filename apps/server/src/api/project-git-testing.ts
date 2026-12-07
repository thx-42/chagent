import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  defaultLocale,
  type MachineDescription,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceSchema,
} from "@chagent/shared";
import type { SpawnerLink } from "../computers/link.ts";
import { translate } from "../i18n/i18n.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { createSignedInApp } from "./testing.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

const gibibyte = 1024 ** 3;
const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 8,
  memoryBytes: 16 * gibibyte,
  diskBytes: 500 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: true,
};

/** Git as in a fresh container: no global or system configuration of this machine. */
const gitEnv = {
  PATH: process.env.PATH ?? "",
  HOME: tmpdir(),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  LANG: "C",
};

/** Runs a command with `sh -c` in `cwd`, as the project's machine does in /workspace. */
export function sh(cwd: string, command: string) {
  return new Promise<SpawnerResult<"project.exec">>((resolve) => {
    execFile("sh", ["-c", command], { cwd, env: gitEnv }, (error, out, err) => {
      const code = error?.code;
      resolve({
        exitCode: typeof code === "number" ? code : error ? 1 : 0,
        stdout: out,
        stderr: err,
        truncated: false,
        timedOut: false,
        durationMs: 1,
      });
    });
  });
}

/** A signed-in server whose running project's /workspace is a temporary folder. */
export async function gitServer() {
  const dir = await mkdtemp(join(tmpdir(), "chagent-git-"));
  const link: Pick<SpawnerLink, "request" | "connected"> = {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      let answer: unknown = { state: "running" };
      if (request.type === "machine.describe") answer = description;
      if (request.type === "machine.usage") {
        answer = { cpuPercent: 5, memoryUsedBytes: 1, diskUsedBytes: 1 };
      }
      if (request.type === "project.exec") {
        answer = await sh(dir, request.command);
      }
      return answer as SpawnerResult<R["type"]>;
    },
  };
  const server = await createSignedInApp({
    links: { of: () => link as SpawnerLink },
  });
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
  await refreshLocalMachine(server.db, link);
  const workspace = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  );
  const projects = `/api/workspaces/${workspace.id}/projects`;
  const created = projectSchema.parse(
    await (
      await server.browser.post(projects, {
        name: "kumo-web",
        machineId: "local",
        source: { kind: "empty" },
        size: "medium",
      })
    ).json(),
  );
  await server.browser.post(`${projects}/${created.id}/start`, {});
  return {
    server,
    dir,
    git: `${projects}/${created.id}/git`,
    sh: (command: string) => sh(dir, command),
    async cleanup() {
      await server.cleanup();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/** A repository with a local identity, on `main`. */
export const initRepository = [
  "git init -q -b main",
  "git config user.name 'Teo Test'",
  "git config user.email teo@example.com",
].join(" && ");
