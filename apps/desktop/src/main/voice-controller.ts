import { join } from "node:path";
import { app, globalShortcut, type WebContents } from "electron";
import { z } from "zod";
import { bridgeChannels } from "../bridge-api.ts";
import { handleBridge, type Signed } from "./bridge-handler.ts";
import { logger } from "./log.ts";
import { VoiceService } from "./voice-service.ts";

/** About two minutes of speech at 16 kHz: longer is not a dictation. */
const maxSamples = 16_000 * 120;
const samplesSchema = z
  .instanceof(Float32Array)
  .refine((samples) => samples.length > 0 && samples.length <= maxSamples);

/** Dictation for the instance's page (D-197). */
export class VoiceController {
  readonly #page: WebContents;
  readonly #signed: () => Signed | undefined;
  readonly #voice: VoiceService;

  constructor(page: WebContents, signed: () => Signed | undefined) {
    this.#page = page;
    this.#signed = signed;
    this.#voice = new VoiceService(
      join(app.getPath("userData"), "voice"),
      (state) => {
        if (!page.isDestroyed()) page.send(bridgeChannels.voiceChanged, state);
      },
    );
  }

  /** ⌥Space brings chagent forward and starts dictating, or sends. */
  install(show: () => void): void {
    const handle = (
      channel: string,
      run: (...args: unknown[]) => Promise<unknown>,
    ) => handleBridge(this.#page, this.#signed, channel, run);
    handle(bridgeChannels.voice, () => this.#voice.state());
    handle(bridgeChannels.installVoice, () => this.#voice.install());
    handle(bridgeChannels.removeVoice, () => this.#voice.remove());
    handle(bridgeChannels.transcribe, (samples) =>
      this.#voice.transcribe(samplesSchema.parse(samples)),
    );
    const registered = globalShortcut.register("Alt+Space", () => {
      if (this.#signed() === undefined) return;
      show();
      this.#page.send(bridgeChannels.dictate);
    });
    if (!registered) {
      logger.warn("⌥Space is taken by another app: dictate with the button");
    }
  }

  stop(): void {
    globalShortcut.unregisterAll();
    this.#voice.stop();
  }
}
