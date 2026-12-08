import { createHash } from "node:crypto";
import type { Logger } from "pino";
import { Client } from "ssh2";
import { AppError } from "../errors.ts";

export type SshTarget = {
  host: string;
  port: number;
  username: string;
  privateKey: string;
};

export type SshProbe = {
  fingerprint: string;
  os: string;
  arch: string;
  docker: string | null;
};

export type SshOptions = {
  /** Refuse the connection when the host key differs from this one. */
  expectFingerprint?: string;
  timeoutMs?: number;
  logger?: Logger;
};

type CommandResult = { code: number; stdout: string };

const defaultTimeoutMs = 15_000;

/**
 * OpenSSH's form of a host key fingerprint: "SHA256:" + base64 without
 * padding of the key's SHA-256.
 */
export function fingerprintOf(hostKey: Buffer): string {
  const digest = createHash("sha256").update(hostKey).digest("base64");
  return `SHA256:${digest.replace(/=+$/, "")}`;
}

function unreachable(cause: unknown, logger?: Logger): AppError {
  logger?.warn(
    { err: cause },
    "SSH connection failed: address, port, user or key",
  );
  return new AppError("SSH_UNREACHABLE", "machines:errors.unreachable", {
    cause,
  });
}

function hostChanged(cause: unknown, logger?: Logger): AppError {
  logger?.warn({ err: cause }, "SSH host key changed: connection refused");
  return new AppError("SSH_HOST_CHANGED", "machines:errors.hostChanged", {
    cause,
  });
}

/** Opens one connection; the host key is checked, never trusted blindly. */
export function openSsh(
  target: SshTarget,
  options: SshOptions = {},
): Promise<{ client: Client; fingerprint: string }> {
  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
  const expected = options.expectFingerprint;
  const client = new Client();
  let fingerprint = "";
  let changed = false;
  const opened = new Promise<Client>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (error?: AppError) => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      if (error) {
        client.end();
        reject(error);
      } else {
        resolve(client);
      }
    };
    timer = setTimeout(
      () =>
        settle(
          unreachable(
            new Error(`SSH connection timed out after ${timeoutMs} ms`),
            options.logger,
          ),
        ),
      timeoutMs,
    );
    client.on("ready", () => settle());
    client.on("error", (cause) =>
      settle(
        changed
          ? hostChanged(cause, options.logger)
          : unreachable(cause, options.logger),
      ),
    );
    client.connect({
      host: target.host,
      port: target.port,
      username: target.username,
      privateKey: target.privateKey,
      readyTimeout: timeoutMs,
      hostVerifier: (hostKey: Buffer) => {
        fingerprint = fingerprintOf(hostKey);
        if (expected !== undefined && fingerprint !== expected) {
          changed = true;
          return false;
        }
        return true;
      },
    });
  });
  return opened.then((connected) => ({ client: connected, fingerprint }));
}

export function exec(client: Client, command: string): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    client.exec(command, (error, stream) => {
      if (error) {
        reject(error);
        return;
      }
      let stdout = "";
      let code = 0;
      stream.setEncoding("utf8");
      stream.on("data", (chunk: string) => {
        stdout += chunk;
      });
      stream.on("exit", (exitCode: number) => {
        code = exitCode;
      });
      stream.on("close", () => resolve({ code, stdout }));
      stream.on("error", reject);
    });
  });
}

/** `uname -sm` gives the kernel and architecture, e.g. "Linux x86_64". */
function systemOf(uname: string): { kernel: string; arch: string } {
  const [kernel = "", arch = ""] = uname.trim().split(/\s+/);
  return { kernel, arch };
}

function prettyName(release: string): string | undefined {
  const value = /^PRETTY_NAME=(.*)$/m.exec(release)?.[1]?.trim();
  return value?.replace(/^"(.*)"$/, "$1");
}

/** One connection: the host key, the system and Docker; the key is not trusted blindly. */
export async function probeSsh(
  target: SshTarget,
  options: SshOptions = {},
): Promise<SshProbe> {
  const { client, fingerprint } = await openSsh(target, options);
  try {
    const uname = await exec(client, "uname -sm");
    const release = await exec(client, "cat /etc/os-release");
    const docker = await exec(
      client,
      "docker version --format '{{.Server.Version}}'",
    );
    const system = systemOf(uname.stdout);
    return {
      fingerprint,
      os: prettyName(release.stdout) ?? system.kernel,
      arch: system.arch,
      docker:
        docker.code === 0 && docker.stdout.trim() !== ""
          ? docker.stdout.trim()
          : null,
    };
  } catch (cause) {
    throw unreachable(cause, options.logger);
  } finally {
    client.end();
  }
}
