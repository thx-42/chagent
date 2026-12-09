import { join } from "node:path";
import type { ThisMac } from "@chagent/shared";
import { type UtilityProcess, utilityProcess } from "electron";
import { logger } from "./log.ts";
import { macFiles, spawnerUrl } from "./mac-link.ts";

export type NodeState = ThisMac["node"];

const firstDelayMs = 2_000;
const longestDelayMs = 60_000;

/**
 * Runs chagent-node while the app is open, so the agents can work in the
 * chosen folders (D-196). It restarts after a crash, a little later each time.
 */
export class NodeService {
  readonly #onState: (state: NodeState) => void;
  /** The Mac's screen, answering chagent-node's `host.*` requests (D-198). */
  readonly #onMessage: (message: unknown) => Promise<unknown>;
  #child: UtilityProcess | undefined;
  #timer: NodeJS.Timeout | undefined;
  #delayMs = firstDelayMs;
  #wanted: { origin: string; dir: string } | undefined;
  state: NodeState = "off";

  constructor(
    onState: (state: NodeState) => void,
    onMessage: (message: unknown) => Promise<unknown>,
  ) {
    this.#onState = onState;
    this.#onMessage = onMessage;
  }

  start(origin: string, dir: string): void {
    this.stop();
    this.#wanted = { origin, dir };
    this.#delayMs = firstDelayMs;
    this.#spawn();
  }

  stop(): void {
    this.#wanted = undefined;
    clearTimeout(this.#timer);
    this.#child?.kill();
    this.#child = undefined;
    this.#set("off");
  }

  #spawn(): void {
    const wanted = this.#wanted;
    if (wanted === undefined) return;
    const files = macFiles(wanted.dir);
    const child = utilityProcess.fork(
      join(import.meta.dirname, "chagent-node.mjs"),
      [],
      {
        serviceName: "chagent-node",
        stdio: "pipe",
        env: {
          ...process.env,
          CHAGENT_SPAWNER_URL: spawnerUrl(wanted.origin),
          CHAGENT_SPAWNER_TOKEN_FILE: files.token,
          CHAGENT_FOLDERS_FILE: files.folders,
          CHAGENT_FOLDER_BASE: files.projects,
        },
      },
    );
    this.#child = child;
    this.#set("starting");
    child.on("spawn", () => this.#set("running"));
    child.on("message", (message: unknown) => {
      void this.#onMessage(message).then((reply) => {
        if (reply !== undefined && this.#child === child) {
          child.postMessage(reply);
        }
      });
    });
    // Read both pipes: a full pipe would stall chagent-node.
    child.stdout?.on("data", (chunk: Buffer) =>
      logger.info({ node: chunk.toString().trim() }, "chagent-node"),
    );
    child.stderr?.on("data", (chunk: Buffer) =>
      logger.warn({ node: chunk.toString().trim() }, "chagent-node"),
    );
    child.on("exit", (code) => {
      if (this.#child !== child) return;
      this.#child = undefined;
      logger.warn({ code }, "chagent-node stopped");
      this.#set("failed");
      this.#timer = setTimeout(() => this.#spawn(), this.#delayMs);
      this.#delayMs = Math.min(this.#delayMs * 2, longestDelayMs);
    });
  }

  #set(state: NodeState): void {
    this.state = state;
    this.#onState(state);
  }
}
