import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  defaultLocale,
  type MachineDescription,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceSchema,
} from "@felis/shared";
import pino from "pino";
import type { SpawnerLink } from "../computers/link.ts";
import { translate } from "../i18n/i18n.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { createGitAccess, type GitAccess } from "../projects/git-access.ts";
import type { ModelFactory } from "../runs/model.ts";
import { createSignedInApp } from "./testing.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

const silent = pino({ level: "silent" });
const gibibyte = 1024 ** 3;
const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 8,
  memoryBytes: 16 * gibibyte,
  diskBytes: 500 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: true,
  lanIsolated: true,
  isolation: "container",
};

/**
 * A default identity that a repository's own configuration overrides: git guesses none on a CI
 * runner, where a commit would fail, while a laptop has a user name and a host to guess from.
 */
function fallbackIdentity(): string {
  const file = join(tmpdir(), "felis-test-gitconfig");
  writeFileSync(
    file,
    "[user]\n\tname = felis test\n\temail = test@felis.local\n",
  );
  return file;
}

/** Git as in a fresh container: no global or system configuration of this machine. */
const gitEnv = {
  PATH: process.env.PATH ?? "",
  HOME: tmpdir(),
  GIT_CONFIG_GLOBAL: fallbackIdentity(),
  GIT_CONFIG_NOSYSTEM: "1",
  LANG: "C",
};

/** Runs a command with `sh -c` in `cwd`, as the project's machine does in /workspace. */
export function sh(cwd: string, command: string) {
  return new Promise<SpawnerResult<"project.exec">>((resolve) => {
    // No input, as in the container: a tool like rg then searches the folder.
    execFile(
      "sh",
      ["-c", `exec </dev/null\n${command}`],
      { cwd, env: gitEnv },
      (error, out, err) => {
        const code = error?.code;
        resolve({
          exitCode: typeof code === "number" ? code : error ? 1 : 0,
          stdout: out,
          stderr: err,
          truncated: false,
          timedOut: false,
          durationMs: 1,
        });
      },
    );
  });
}

/**
 * A machine's link whose project runs commands and keeps files in `dir`, which
 * stands for the container's /workspace, absolute paths included.
 */
export function folderLink(
  dir: string,
  answers: LinkRequest[] = [],
): Pick<SpawnerLink, "request" | "connected"> {
  const at = (path: string) =>
    path.startsWith("/workspace") ? join(dir, path.slice(10)) : join(dir, path);
  return {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      let answer: unknown = { state: "running" };
      if (request.type === "project.git.answer") answers.push(request);
      if (request.type === "machine.describe") answer = description;
      if (request.type === "machine.usage") {
        answer = { cpuPercent: 5, memoryUsedBytes: 1, diskUsedBytes: 1 };
      }
      if (request.type === "project.exec") {
        answer = await sh(
          at(request.cwd ?? "."),
          request.command.replaceAll("/workspace", dir),
        );
      }
      if (request.type === "project.file.read") {
        const bytes = await readFile(at(request.path));
        const content = bytes.subarray(0, request.maxBytes).toString();
        answer = { content, truncated: bytes.length > request.maxBytes };
      }
      if (request.type === "project.file.write") {
        const target = at(request.path);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, request.content);
        answer = { bytes: Buffer.byteLength(request.content) };
      }
      return answer as SpawnerResult<R["type"]>;
    },
  };
}

/** A signed-in server whose running project's /workspace is a temporary folder. */
export async function gitServer(
  options: { access?: boolean; modelFactory?: ModelFactory } = {},
) {
  const dir = await mkdtemp(join(tmpdir(), "felis-git-"));
  /** The answers to Git credential asks, as the spawner receives them. */
  const answers: LinkRequest[] = [];
  const link = folderLink(dir, answers);
  const links = { of: () => link as SpawnerLink };
  let access: GitAccess | undefined;
  const server = await createSignedInApp({
    links,
    ...(options.modelFactory && { modelFactory: options.modelFactory }),
    ...(options.access && {
      gitAccess: (deps) => {
        access = createGitAccess({ ...deps, links, logger: silent });
        return access;
      },
    }),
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
    project: created,
    workspaceId: workspace.id,
    answers,
    access,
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
