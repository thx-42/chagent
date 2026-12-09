import { join } from "node:path";
import type { VoiceState } from "@chagent/shared";
import { type UtilityProcess, utilityProcess } from "electron";
import { transcribeReplySchema } from "../voice/worker-api.ts";
import { logger } from "./log.ts";
import {
  installModel,
  modelDir,
  modelInstalled,
  parakeet,
  removeModel,
  VoiceInstallError,
} from "./voice-model.ts";

/** The 1.2 GB model leaves memory after this long without dictation (D-197). */
const idleMs = 5 * 60_000;

export class VoiceError extends Error {
  readonly code: "no-voice" | "failed";

  constructor(code: "no-voice" | "failed") {
    super(code);
    this.code = code;
  }
}

type Waiting = { done: (text: string) => void; fail: (error: Error) => void };

/** Dictation on this Mac: its model, and the process that runs it. */
export class VoiceService {
  readonly #dir: string;
  readonly #onState: (state: VoiceState) => void;
  #state: VoiceState | undefined;
  #installing: AbortController | undefined;
  #worker: UtilityProcess | undefined;
  #idle: NodeJS.Timeout | undefined;
  #nextId = 0;
  readonly #waiting = new Map<number, Waiting>();

  constructor(dir: string, onState: (state: VoiceState) => void) {
    this.#dir = dir;
    this.#onState = onState;
  }

  async state(): Promise<VoiceState> {
    if (this.#state !== undefined) return this.#state;
    return (await modelInstalled(this.#dir))
      ? { state: "installed", bytes: parakeet.bytes }
      : { state: "absent", bytes: parakeet.bytes };
  }

  /** Starts the download; its progress and its end come through onState. */
  async install(): Promise<VoiceState> {
    if (this.#installing === undefined) {
      const abort = new AbortController();
      this.#installing = abort;
      void this.#install(abort.signal);
    }
    return this.state();
  }

  async remove(): Promise<VoiceState> {
    this.#installing?.abort();
    this.#stopWorker();
    await removeModel(this.#dir);
    this.#set(undefined);
    return this.state();
  }

  async transcribe(samples: Float32Array): Promise<string> {
    if (!(await modelInstalled(this.#dir))) throw new VoiceError("no-voice");
    const worker = this.#workerNow();
    const id = this.#nextId++;
    const text = new Promise<string>((done, fail) =>
      this.#waiting.set(id, { done, fail }),
    );
    worker.postMessage({ id, modelDir: modelDir(this.#dir), samples });
    return text;
  }

  stop(): void {
    this.#installing?.abort();
    this.#stopWorker();
  }

  async #install(signal: AbortSignal): Promise<void> {
    const total = parakeet.archiveBytes;
    let shown = 0;
    this.#set({ state: "installing", done: 0, total });
    try {
      await installModel(
        this.#dir,
        (done) => {
          // About every percent: enough for a progress bar.
          if (done - shown < total / 100) return;
          shown = done;
          this.#set({ state: "installing", done, total });
        },
        signal,
      );
      this.#set(undefined);
    } catch (error) {
      logger.warn({ err: error }, "dictation model install failed");
      const reason =
        error instanceof VoiceInstallError ? error.reason : "download";
      this.#set(signal.aborted ? undefined : { state: "failed", reason });
    } finally {
      this.#installing = undefined;
    }
  }

  #set(state: VoiceState | undefined): void {
    this.#state = state;
    void this.state().then(this.#onState);
  }

  #workerNow(): UtilityProcess {
    clearTimeout(this.#idle);
    this.#idle = setTimeout(() => this.#stopWorker(), idleMs);
    if (this.#worker !== undefined) return this.#worker;
    const worker = utilityProcess.fork(
      join(import.meta.dirname, "voice-worker.cjs"),
      [],
      { serviceName: "chagent-voice" },
    );
    worker.on("message", (message: unknown) => {
      const reply = transcribeReplySchema.safeParse(message);
      if (!reply.success) return;
      const waiting = this.#waiting.get(reply.data.id);
      this.#waiting.delete(reply.data.id);
      if (reply.data.ok) waiting?.done(reply.data.text);
      else {
        logger.warn({ error: reply.data.error }, "dictation failed");
        waiting?.fail(new VoiceError("failed"));
      }
    });
    worker.on("exit", () => {
      if (this.#worker === worker) this.#worker = undefined;
      for (const waiting of this.#waiting.values()) {
        waiting.fail(new VoiceError("failed"));
      }
      this.#waiting.clear();
    });
    this.#worker = worker;
    return worker;
  }

  #stopWorker(): void {
    clearTimeout(this.#idle);
    this.#worker?.kill();
    this.#worker = undefined;
  }
}
