import { join } from "node:path";
import {
  localDictationModelSchema,
  localVoiceModelSchema,
  maxSpokenChars,
} from "@chagent/shared";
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
const languageSchema = z.string().regex(/^[a-z]{2}$/);
const speakSchema = z.tuple([
  z.string().min(1).max(maxSpokenChars),
  z.object({
    speaker: z.number().int().min(0).max(9),
    speed: z.number().min(0.5).max(2),
    language: languageSchema,
  }),
]);

/** Dictation and reading for the instance's page (D-197, D-200). */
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
    handle(bridgeChannels.voice, () => this.#voice.models());
    handle(bridgeChannels.installVoice, (model) =>
      this.#voice.install(localVoiceModelSchema.parse(model)),
    );
    handle(bridgeChannels.removeVoice, (model) =>
      this.#voice.remove(localVoiceModelSchema.parse(model)),
    );
    handle(bridgeChannels.transcribe, (samples, model, language) =>
      this.#voice.transcribe(
        localDictationModelSchema.parse(model),
        samplesSchema.parse(samples),
        languageSchema.parse(language),
      ),
    );
    handle(bridgeChannels.speak, (...args) => {
      const [text, options] = speakSchema.parse(args);
      return this.#voice.speak(text, options);
    });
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
