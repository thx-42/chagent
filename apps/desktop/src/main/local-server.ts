import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { app, type UtilityProcess, utilityProcess } from "electron";
import { z } from "zod";
import { probeInstance } from "./device-login.ts";
import { installRuntime, serverEntry } from "./local-runtime.ts";
import { logger } from "./log.ts";
import { updateKey } from "./update/key.ts";

/** Where each release keeps its files, the server for this Mac among them. */
const releaseDownloads = "https://github.com/thx-42/chagent/releases/download";

const settingsSchema = z.object({ port: z.number().int().min(1024) });
const firstDelayMs = 2_000;
const longestDelayMs = 60_000;
const readyWithinMs = 90_000;

/** Where the instance of this Mac keeps everything (D-201). */
export function localFiles(dir: string) {
  return {
    dir,
    data: join(dir, "data"),
    settings: join(dir, "local.json"),
    runtimes: join(dir, "runtime"),
    setupToken: join(dir, "setup.token"),
    account: join(dir, "account.json"),
    log: join(dir, "server.log"),
  };
}

export type Progress = (done: number, total: number) => void;

/**
 * The server's code and pages: fetched from this version's release the first
 * time (D-202), straight from the repository in development.
 */
async function serverRoot(dir: string, onBytes: Progress): Promise<string> {
  if (!app.isPackaged) return join(import.meta.dirname, "..", "..", "..");
  const publicKey = updateKey();
  if (publicKey === undefined) {
    throw new Error(
      "this build has no release key: it cannot fetch the server",
    );
  }
  const version = app.getVersion();
  const archiveUrl = `${releaseDownloads}/v${version}/chagent-server-mac-${process.arch}.tar.gz`;
  return installRuntime(
    dir,
    version,
    { archiveUrl, signatureUrl: `${archiveUrl}.sig`, publicKey },
    onBytes,
  );
}

function serverPaths(root: string) {
  return {
    entry: serverEntry(root),
    web: join(root, "apps", "web", "dist"),
    nodeBundle: join(import.meta.dirname, "chagent-node.mjs"),
  };
}

/** A free port on this Mac, chosen once and then kept: the address does not change. */
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === "object" && address !== null
          ? resolve(address.port)
          : reject(new Error("no port was given")),
      );
    });
  });
}

async function portOf(settings: string): Promise<number> {
  const stored = await readFile(settings, "utf8").then(
    (text) => settingsSchema.safeParse(JSON.parse(text)),
    () => undefined,
  );
  if (stored?.success) return stored.data.port;
  const port = await freePort();
  await writeFile(settings, JSON.stringify({ port }));
  return port;
}

/**
 * chagent itself, run by the app for whoever uses it without a server (D-201):
 * on 127.0.0.1 only, while the app runs, restarted after a crash.
 */
export class LocalServer {
  readonly #files: ReturnType<typeof localFiles>;
  #child: UtilityProcess | undefined;
  #timer: NodeJS.Timeout | undefined;
  #delayMs = firstDelayMs;
  #origin: string | undefined;
  #wanted = false;

  constructor(dir: string) {
    this.#files = localFiles(dir);
  }

  get files() {
    return this.#files;
  }

  /** The origin of this Mac's instance, once it has been chosen. */
  async origin(): Promise<string> {
    this.#origin ??= `http://localhost:${await portOf(this.#files.settings)}`;
    return this.#origin;
  }

  /** Starts it if needed (fetching it the first time), and resolves once it answers. */
  async start(onBytes: Progress = () => undefined): Promise<string> {
    await mkdir(this.#files.data, { recursive: true });
    const origin = await this.origin();
    if (!this.#wanted) {
      const root = await serverRoot(this.#files.runtimes, onBytes);
      this.#wanted = true;
      this.#delayMs = firstDelayMs;
      this.#spawn(origin, root);
    }
    await this.#ready(origin);
    return origin;
  }

  stop(): void {
    this.#wanted = false;
    clearTimeout(this.#timer);
    this.#child?.kill();
    this.#child = undefined;
  }

  async #ready(origin: string): Promise<void> {
    const until = Date.now() + readyWithinMs;
    for (;;) {
      try {
        await probeInstance(origin);
        return;
      } catch (error) {
        if (Date.now() > until) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  #spawn(origin: string, root: string): void {
    if (!this.#wanted) return;
    const paths = serverPaths(root);
    const port = new URL(origin).port;
    const child = utilityProcess.fork(paths.entry, [], {
      serviceName: "chagent-server",
      stdio: "pipe",
      env: {
        ...process.env,
        NODE_ENV: "production",
        CHAGENT_LISTEN: `127.0.0.1:${port}`,
        CHAGENT_ORIGIN: origin,
        CHAGENT_DATA_DIR: this.#files.data,
        CHAGENT_WEB_DIR: paths.web,
        CHAGENT_NODE_BUNDLE: paths.nodeBundle,
        CHAGENT_SETUP_TOKEN_FILE: this.#files.setupToken,
        // Machines and their pairing: this Mac links itself through them (D-202).
        CHAGENT_SPAWNER_TOKEN_FILE: join(this.#files.data, "spawner.token"),
      },
    });
    this.#child = child;
    // The server's own journal, kept beside its data; both pipes are read.
    const log = createWriteStream(this.#files.log, { flags: "a" });
    child.stdout?.pipe(log);
    child.stderr?.pipe(log);
    child.on("exit", (code) => {
      log.end();
      if (this.#child !== child) return;
      this.#child = undefined;
      logger.warn({ code }, "the local chagent server stopped");
      this.#timer = setTimeout(() => this.#spawn(origin, root), this.#delayMs);
      this.#delayMs = Math.min(this.#delayMs * 2, longestDelayMs);
    });
  }
}
