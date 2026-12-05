import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { createProcessRelay } from "../../computers/process-relay.ts";
import { ProcessTransport } from "../process-transport.ts";

export type LocalProcess = {
  transport: ProcessTransport;
  child: ChildProcessWithoutNullStreams;
  exited: Promise<number | null>;
};

const running = new Set<ChildProcessWithoutNullStreams>();

/**
 * Starts a real process and joins it to an MCP transport through the relay,
 * the way the spawner does for a server running in a computer.
 */
export function startLocalProcess(
  command: string[],
  waitMs = 30_000,
): LocalProcess {
  const [file, ...args] = command;
  if (!file) throw new Error("startLocalProcess: the command is empty.");
  const relay = createProcessRelay(waitMs);
  const child = spawn(file, args, { stdio: ["pipe", "pipe", "pipe"] });
  running.add(child);
  const exited = new Promise<number | null>((done) => {
    child.once("exit", (code) => {
      running.delete(child);
      done(code);
    });
  });
  const transport = new ProcessTransport((listener) => {
    const { sessionId, joined } = relay.open(listener);
    child.stdout.on("data", (chunk: Buffer) =>
      relay.fromSpawner(sessionId, new Uint8Array(chunk)),
    );
    child.stderr.on("data", (chunk: Buffer) =>
      relay.fromSpawnerText(sessionId, chunk.toString()),
    );
    child.once("exit", () => relay.end(sessionId));
    relay.join(sessionId, {
      send: (bytes) => child.stdin.write(bytes),
      close: () => child.stdin.end(),
    });
    return joined;
  });
  return { transport, child, exited };
}

/** Kills the processes a test left running. */
export function stopLocalProcesses(): void {
  for (const child of running) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
  running.clear();
}
