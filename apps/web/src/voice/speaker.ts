import { maxSpokenChars } from "@chagent/shared";
import { desktopBridge } from "../desktop/bridge.ts";
import { currentLocale } from "../i18n/i18n.ts";
import { speakWithMac, stopMacVoice } from "./read-aloud.ts";
import { speechByApi } from "./voice-api.ts";
import type { VoiceSettings } from "./voice-settings.ts";

/** What is being read now: one at a time, the next replaces it. */
let current: { stop: () => void } | undefined;

/** Whether the chosen reader can work here: the Mac's own need the Mac app. */
export function canReadAloud(settings: VoiceSettings): boolean {
  return settings.reading.kind === "api" || desktopBridge() !== undefined;
}

function play(audio: HTMLAudioElement, rate: number, onEnd: () => void): void {
  audio.playbackRate = rate;
  audio.addEventListener("ended", onEnd);
  audio.addEventListener("error", onEnd);
  current = {
    stop: () => {
      audio.pause();
      onEnd();
    },
  };
  void audio.play().catch(onEnd);
}

function playSamples(
  samples: Float32Array<ArrayBuffer>,
  sampleRate: number,
  onEnd: () => void,
): void {
  const context = new AudioContext();
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  const end = () => {
    void context.close();
    onEnd();
  };
  source.addEventListener("ended", end);
  current = { stop: () => source.stop() };
  source.start();
}

/**
 * Reads a text aloud with the chosen reader (D-197, D-200), replacing what
 * was being read; onEnd(true) when it could not.
 */
export function speak(
  text: string,
  settings: VoiceSettings,
  onEnd: (failed: boolean) => void = () => undefined,
): void {
  stopSpeaking();
  let ended = false;
  const finish = (failed: boolean) => {
    if (ended) return;
    ended = true;
    current = undefined;
    onEnd(failed);
  };
  const reading = settings.reading;
  const cut = text.slice(0, maxSpokenChars);
  if (reading.kind === "mac") {
    current = { stop: () => stopMacVoice() };
    speakWithMac(cut, reading.voiceURI, settings.rate, () => finish(false));
    return;
  }
  const stopped = { yes: false };
  current = {
    stop: () => {
      stopped.yes = true;
      finish(false);
    },
  };
  const fetched =
    reading.kind === "api"
      ? speechByApi(reading, cut).then((blob) => {
          if (stopped.yes) return;
          const audio = new Audio(URL.createObjectURL(blob));
          play(audio, settings.rate, () => {
            URL.revokeObjectURL(audio.src);
            finish(false);
          });
        })
      : (
          desktopBridge()?.speak(cut, {
            speaker: reading.speaker,
            speed: settings.rate,
            language: currentLocale(),
          }) ?? Promise.reject(new Error("no-voice"))
        ).then((audio) => {
          if (stopped.yes) return;
          playSamples(new Float32Array(audio.samples), audio.sampleRate, () =>
            finish(false),
          );
        });
  fetched.catch(() => finish(true));
}

export function stopSpeaking(): void {
  const playing = current;
  current = undefined;
  playing?.stop();
}
