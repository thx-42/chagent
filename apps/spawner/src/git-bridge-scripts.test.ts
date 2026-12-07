import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const scripts = join(import.meta.dirname, "../../../docker/dev/chagent");
// An absolute, unquoted path, as in the image: Git reads anything else, such
// as a bare `node`, as the name of a `git credential-…` command.
const helper = `${process.execPath} ${join(scripts, "git-credential.mjs")}`;

let dir: string;
let socket: string;
let relay: ChildProcess | undefined;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "chagent-git-"));
  socket = join(dir, "run", "git.sock");
});

afterEach(async () => {
  relay?.kill();
  relay = undefined;
  await rm(dir, { recursive: true, force: true });
});

const env = () => ({
  ...process.env,
  CHAGENT_GIT_SOCKET: socket,
  GIT_TERMINAL_PROMPT: "0",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
});

/** The real relay, and the asks it writes on its stdout. */
async function startRelay(): Promise<AsyncIterator<string>> {
  relay = spawn(process.execPath, [join(scripts, "git-bridge.mjs")], {
    env: env(),
    stdio: ["pipe", "pipe", "inherit"],
  });
  const output = relay.stdout;
  if (!output) throw new Error("the relay has no stdout");
  await vi.waitFor(() => expect(existsSync(socket)).toBe(true));
  return createInterface({ input: output })[Symbol.asyncIterator]();
}

/** The real `git credential fill`, with our helper. */
function fill(): Promise<{ code: number | null; stdout: string }> {
  const git = spawn(
    "git",
    [
      "-c",
      `credential.helper=${helper}`,
      "-c",
      "credential.useHttpPath=true",
      "credential",
      "fill",
    ],
    { env: env(), stdio: ["pipe", "pipe", "ignore"] },
  );
  let stdout = "";
  git.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    stdout += chunk;
  });
  git.stdin.end("protocol=https\nhost=github.com\npath=teo/kumo-web.git\n\n");
  return new Promise((resolve) =>
    git.on("close", (code) => resolve({ code, stdout })),
  );
}

async function answerNext(
  asks: AsyncIterator<string>,
  credential: unknown,
): Promise<Record<string, unknown>> {
  const next = await asks.next();
  const ask = JSON.parse(String(next.value)) as Record<string, unknown>;
  relay?.stdin?.write(`${JSON.stringify({ askId: ask.askId, credential })}\n`);
  return ask;
}

test("a credential a human allowed reaches git", async () => {
  const asks = await startRelay();
  const filled = fill();
  const ask = await answerNext(asks, {
    username: "x-access-token",
    password: "tok",
  });
  expect(ask).toMatchObject({
    protocol: "https",
    host: "github.com",
    path: "teo/kumo-web.git",
  });
  expect(ask.askId).toEqual(expect.any(String));
  const result = await filled;
  expect(result.code).toBe(0);
  expect(result.stdout).toContain("username=x-access-token\n");
  expect(result.stdout).toContain("password=tok\n");
}, 15_000);

test("a refusal leaves git without a password", async () => {
  const asks = await startRelay();
  const filled = fill();
  await answerNext(asks, null);
  const result = await filled;
  expect(result.code).not.toBe(0);
  expect(result.stdout).not.toContain("password=");
}, 15_000);

test("without a relay, the helper answers nothing and succeeds", async () => {
  const helperRun = spawn(
    process.execPath,
    [join(scripts, "git-credential.mjs"), "get"],
    { env: env(), stdio: ["pipe", "pipe", "ignore"] },
  );
  let stdout = "";
  helperRun.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    stdout += chunk;
  });
  helperRun.stdin.end("protocol=https\nhost=github.com\n\n");
  const code = await new Promise((resolve) => helperRun.on("close", resolve));
  expect(code).toBe(0);
  expect(stdout).toBe("");
});
