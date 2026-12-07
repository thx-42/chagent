import { defaultLocale } from "@chagent/shared";
import type { Client, SFTPWrapper } from "ssh2";
import { AppError } from "../errors.ts";
import { type TextKey, translate } from "../i18n/i18n.ts";
import { shellQuote } from "../projects/project-clone.ts";

/** Node 22 pinned for chagent-node, by architecture (uname -m), with its official SHA-256. */
export const nodeRelease = {
  version: "22.23.5",
  x86_64: {
    file: "node-v22.23.5-linux-x64.tar.xz",
    sha256: "cdeb8670a0c81f51b4dc4ac61919f9b1ad917b304bf8221eb939570663d240f8",
  },
  aarch64: {
    file: "node-v22.23.5-linux-arm64.tar.xz",
    sha256: "2babb9eb5264860d540849f4b064a6fbdebcdc323657d9d382ce23d313fd5e09",
  },
};

export type InstallStep = {
  key: "system" | "linger" | "docker" | "node" | "upload" | "service";
  state: "running" | "done" | "failed";
  detail?: string;
};

type Arch = "x86_64" | "aarch64";
type StepKey = InstallStep["key"];
type CommandResult = { code: number; stdout: string; stderr: string };

const stepLabels: Record<StepKey, TextKey> = {
  system: "machines:install.system",
  linger: "machines:install.linger",
  docker: "machines:install.docker",
  node: "machines:install.node",
  upload: "machines:install.upload",
  service: "machines:install.service",
};

const nodePath = "~/.chagent-node/node/bin/node";
const nodeDir = "~/.chagent-node/node";
const downloadDir = "~/.chagent-node/tmp";

/** A step's own failure: its message is the technical detail shown to the user. */
class StepFailure extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = "StepFailure";
  }
}

function run(connection: Client, command: string): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    connection.exec(command, (error, stream) => {
      if (error) {
        reject(error);
        return;
      }
      let stdout = "";
      let stderr = "";
      let code = 0;
      stream.setEncoding("utf8");
      stream.stderr.setEncoding("utf8");
      stream.on("data", (chunk: string) => {
        stdout += chunk;
      });
      stream.stderr.on("data", (chunk: string) => {
        stderr += chunk;
      });
      stream.on("exit", (exitCode: number | null) => {
        code = exitCode ?? 0;
      });
      stream.on("close", () => resolve({ code, stdout, stderr }));
      stream.on("error", reject);
    });
  });
}

function outputOf(result: CommandResult): string {
  return result.stderr.trim() || result.stdout.trim() || `exit ${result.code}`;
}

function ensure(result: CommandResult): void {
  if (result.code !== 0) throw new StepFailure(outputOf(result));
}

function archOf(value: string): Arch | undefined {
  const arch = value.trim();
  return arch === "x86_64" || arch === "aarch64" ? arch : undefined;
}

async function checkSystem(connection: Client): Promise<Arch> {
  const result = await run(connection, "uname -m");
  const arch = archOf(result.stdout);
  if (result.code !== 0 || arch === undefined) {
    throw new StepFailure(result.stdout.trim() || outputOf(result));
  }
  return arch;
}

async function checkLinger(connection: Client): Promise<void> {
  const result = await run(connection, 'loginctl show-user "$USER" -p Linger');
  const enabled = result.stdout
    .split("\n")
    .some((line) => line.trim() === "Linger=yes");
  if (result.code === 0 && enabled) return;
  const user = await run(connection, "id -un");
  const name = user.stdout.trim();
  throw new StepFailure(
    `sudo loginctl enable-linger ${name === "" ? "$USER" : shellQuote(name)}`,
  );
}

async function checkDocker(connection: Client): Promise<void> {
  const result = await run(
    connection,
    "docker info --format '{{.ServerVersion}}'",
  );
  if (result.code !== 0) throw new StepFailure(outputOf(result));
}

async function ensureNode(connection: Client, arch: Arch): Promise<void> {
  const expected = `v${nodeRelease.version}`;
  const installed = await run(connection, `${nodePath} --version`);
  if (installed.code === 0 && installed.stdout.trim() === expected) return;
  const release = nodeRelease[arch];
  const archive = `${downloadDir}/${release.file}`;
  ensure(await run(connection, `mkdir -p ${nodeDir} ${downloadDir}`));
  ensure(
    await run(
      connection,
      `curl -fsSL -o ${archive} https://nodejs.org/dist/${expected}/${release.file}`,
    ),
  );
  const checksum = await run(connection, `sha256sum ${archive}`);
  const actual = checksum.stdout.trim().split(/\s+/)[0] ?? "";
  if (checksum.code !== 0 || actual !== release.sha256) {
    throw new StepFailure(actual === "" ? outputOf(checksum) : actual);
  }
  ensure(
    await run(
      connection,
      `tar -xJf ${archive} -C ${nodeDir} --strip-components=1`,
    ),
  );
  await run(connection, `rm -rf ${downloadDir}`);
}

function openSftp(connection: Client): Promise<SFTPWrapper> {
  return new Promise((resolve, reject) => {
    connection.sftp((error, sftp) => (error ? reject(error) : resolve(sftp)));
  });
}

function writeFile(
  sftp: SFTPWrapper,
  path: string,
  data: string | Buffer,
  mode: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    // ssh2 sets the mode again (fchmod) after opening, existing file included.
    sftp.writeFile(path, data, { mode }, (error) =>
      error ? reject(error) : resolve(),
    );
  });
}

async function upload(
  connection: Client,
  bundle: Buffer,
  token: string,
): Promise<string> {
  const homeResult = await run(connection, 'printf %s "$HOME"');
  ensure(homeResult);
  const home = homeResult.stdout.trim();
  if (!home.startsWith("/")) throw new StepFailure(homeResult.stdout || home);
  const dir = `${home}/.chagent-node`;
  ensure(await run(connection, `mkdir -p ${shellQuote(dir)}`));
  const sftp = await openSftp(connection);
  await writeFile(sftp, `${dir}/chagent-node.mjs`, bundle, 0o644);
  await writeFile(sftp, `${dir}/token`, token, 0o600);
  return home;
}

/** The systemd user unit that keeps chagent-node running. */
export function systemdUnit(serverPort: number): string {
  return `[Unit]
Description=chagent-node
After=network-online.target

[Service]
ExecStart=%h/.chagent-node/node/bin/node %h/.chagent-node/chagent-node.mjs
Environment=CHAGENT_SPAWNER_URL=ws://127.0.0.1:${serverPort}/spawner
Environment=CHAGENT_SPAWNER_TOKEN_FILE=%h/.chagent-node/token
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
`;
}

async function installService(
  connection: Client,
  home: string,
  serverPort: number,
): Promise<void> {
  const dir = `${home}/.config/systemd/user`;
  ensure(await run(connection, `mkdir -p ${shellQuote(dir)}`));
  const sftp = await openSftp(connection);
  await writeFile(
    sftp,
    `${dir}/chagent-node.service`,
    systemdUnit(serverPort),
    0o644,
  );
  const active = await run(
    connection,
    "systemctl --user is-active chagent-node",
  );
  const verb =
    active.code === 0 && active.stdout.trim() === "active"
      ? "restart"
      : "enable --now";
  ensure(
    await run(
      connection,
      `systemctl --user daemon-reload && systemctl --user ${verb} chagent-node`,
    ),
  );
}

async function step<T>(
  key: StepKey,
  onStep: (step: InstallStep) => void,
  action: () => Promise<T>,
): Promise<T> {
  onStep({ key, state: "running" });
  try {
    const value = await action();
    onStep({ key, state: "done" });
    return value;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    onStep({ key, state: "failed", detail });
    throw new AppError("SSH_INSTALL_FAILED", "machines:errors.installFailed", {
      cause: error,
      params: { step: translate(defaultLocale, stepLabels[key]), detail },
    });
  }
}

/** Installs or updates chagent-node over an open SSH connection; each step reported. */
export async function installChagentNode(
  connection: Client,
  input: { bundle: Buffer; token: string; serverPort: number },
  onStep: (step: InstallStep) => void,
): Promise<void> {
  const arch = await step("system", onStep, () => checkSystem(connection));
  await step("linger", onStep, () => checkLinger(connection));
  await step("docker", onStep, () => checkDocker(connection));
  await step("node", onStep, () => ensureNode(connection, arch));
  const home = await step("upload", onStep, () =>
    upload(connection, input.bundle, input.token),
  );
  await step("service", onStep, () =>
    installService(connection, home, input.serverPort),
  );
}
