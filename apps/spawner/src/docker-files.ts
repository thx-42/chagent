import type { SpawnerResult } from "@chagent/shared";
import type Docker from "dockerode";
import {
  DriverError,
  ensureContainerExists,
  HOME,
  MAX_OUTPUT_BYTES,
  runCommand,
  stderrText,
} from "./docker-runtime.ts";
import { containerName } from "./names.ts";

export async function execInComputer(
  docker: Docker,
  input: {
    computerId: string;
    command: string;
    cwd?: string | undefined;
    timeoutMs: number;
  },
): Promise<SpawnerResult<"exec">> {
  const container = await ensureContainerExists(
    docker.getContainer(containerName(input.computerId)),
    input.computerId,
  );
  const seconds = String(Math.ceil(input.timeoutMs / 1000));
  const outcome = await runCommand(docker, {
    container,
    cmd: ["timeout", "--kill-after=2", seconds, "bash", "-lc", input.command],
    user: "agent",
    cwd: input.cwd ?? HOME,
    stdoutLimit: MAX_OUTPUT_BYTES,
  });
  return {
    exitCode: outcome.exitCode,
    stdout: outcome.stdout.bytes.toString("utf8"),
    stderr: outcome.stderr.bytes.toString("utf8"),
    truncated: outcome.stdout.truncated || outcome.stderr.truncated,
    timedOut: outcome.exitCode === 124 || outcome.exitCode === 137,
    durationMs: outcome.durationMs,
  };
}

export async function readComputerFile(
  docker: Docker,
  input: { computerId: string; path: string; maxBytes: number },
): Promise<SpawnerResult<"file.read">> {
  const container = await ensureContainerExists(
    docker.getContainer(containerName(input.computerId)),
    input.computerId,
  );
  const outcome = await runCommand(docker, {
    container,
    cmd: ["head", "-c", String(input.maxBytes + 1), "--", input.path],
    user: "agent",
    cwd: HOME,
    stdoutLimit: input.maxBytes + 1,
  });
  if (outcome.exitCode !== 0) {
    throw new DriverError(
      "NOT_FOUND",
      `Fichier « ${input.path} » illisible dans le computer « ${input.computerId} » : ${stderrText(outcome)}`,
    );
  }
  const truncated =
    outcome.stdout.bytes.length > input.maxBytes || outcome.stdout.truncated;
  return {
    content: outcome.stdout.bytes.subarray(0, input.maxBytes).toString("utf8"),
    truncated,
  };
}

export async function writeComputerFile(
  docker: Docker,
  input: { computerId: string; path: string; content: string },
): Promise<SpawnerResult<"file.write">> {
  const container = await ensureContainerExists(
    docker.getContainer(containerName(input.computerId)),
    input.computerId,
  );
  const outcome = await runCommand(docker, {
    container,
    cmd: [
      "sh",
      "-c",
      'mkdir -p "$(dirname "$1")" && cat > "$1"',
      "sh",
      input.path,
    ],
    user: "agent",
    cwd: HOME,
    stdoutLimit: MAX_OUTPUT_BYTES,
    stdin: input.content,
  });
  if (outcome.exitCode !== 0) {
    throw new DriverError(
      "DOCKER_FAILED",
      `Écriture de « ${input.path} » impossible : ${stderrText(outcome)}. Vérifiez les droits du dossier dans le computer.`,
    );
  }
  return { bytes: Buffer.byteLength(input.content, "utf8") };
}
