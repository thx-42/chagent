import type { ChagentDesktop } from "@chagent/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { desktopBridge } from "../desktop/bridge.ts";
import { i18n } from "../i18n/i18n.ts";
import { type Recording, startRecording } from "./record.ts";

export type DictationState = "idle" | "listening" | "transcribing";

/** What a test may stand in for: the bridge, the microphone, the time limit. */
export type DictationDeps = {
  bridge?: () => ChagentDesktop | undefined;
  startRecording?: () => Promise<Recording>;
  limitMs?: number;
};

/** Under two minutes: the Mac refuses longer samples, and a dictation is short. */
const defaultLimitMs = 118_000;

function messageOf(failure: unknown): string {
  const name = failure instanceof Error ? failure.name : "";
  const code = failure instanceof Error ? failure.message : "";
  if (code === "no-voice") return i18n.t("chat:dictation.notInstalled");
  if (
    name === "NotAllowedError" ||
    name === "NotFoundError" ||
    name === "NotReadableError"
  ) {
    return i18n.t("chat:dictation.micDenied");
  }
  return i18n.t("chat:dictation.failed");
}

function useDictationAvailability(bridge: ChagentDesktop | undefined): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (bridge === undefined) return;
    let live = true;
    bridge.voice().then(
      (voice) => {
        if (live) setAvailable(voice.state === "installed");
      },
      () => {
        // The bridge is there but cannot answer: the mic stays hidden.
        if (live) setAvailable(false);
      },
    );
    const off = bridge.onVoice((voice) =>
      setAvailable(voice.state === "installed"),
    );
    return () => {
      live = false;
      off();
    };
  }, [bridge]);
  return available;
}

type DictationOptions = {
  bridge: () => ChagentDesktop | undefined;
  start: () => Promise<Recording>;
  limitMs: number;
  available: () => boolean;
  onState: (state: DictationState) => void;
  onSeconds: (seconds: number) => void;
  onError: (message: string | undefined) => void;
  onText: (text: string) => void;
};

/** The microphone and its clock, kept outside React so a render never resets it. */
class Dictation {
  readonly #options: DictationOptions;
  #phase: DictationState = "idle";
  #recording: Recording | undefined;
  #timer: ReturnType<typeof setInterval> | undefined;
  #starting = false;
  #disposed = false;

  constructor(options: DictationOptions) {
    this.#options = options;
  }

  toggle(): void {
    if (this.#phase === "listening") void this.#finish();
    else if (this.#phase === "idle") void this.#listen();
  }

  cancel(): void {
    if (this.#phase !== "listening") return;
    this.#recording?.cancel();
    this.#recording = undefined;
    this.#stopTimer();
    this.#options.onSeconds(0);
    this.#change("idle");
  }

  dispose(): void {
    this.#disposed = true;
    this.#recording?.cancel();
    this.#recording = undefined;
    this.#stopTimer();
  }

  async #listen(): Promise<void> {
    if (this.#phase !== "idle" || this.#starting) return;
    if (!this.#options.available()) {
      this.#options.onError(i18n.t("chat:dictation.notInstalled"));
      return;
    }
    this.#starting = true;
    this.#options.onError(undefined);
    try {
      const open = await this.#options.start();
      if (this.#disposed || this.#phase !== "idle") {
        open.cancel();
        return;
      }
      this.#recording = open;
      let elapsed = 0;
      this.#options.onSeconds(0);
      this.#change("listening");
      this.#timer = setInterval(() => {
        elapsed += 1;
        this.#options.onSeconds(elapsed);
        if (elapsed * 1000 >= this.#options.limitMs) void this.#finish();
      }, 1000);
    } catch (failure) {
      this.#options.onError(messageOf(failure));
      this.#change("idle");
    } finally {
      this.#starting = false;
    }
  }

  async #finish(): Promise<void> {
    if (this.#phase !== "listening") return;
    const open = this.#recording;
    this.#recording = undefined;
    this.#stopTimer();
    this.#change("transcribing");
    if (open === undefined) {
      this.#change("idle");
      return;
    }
    try {
      const bridge = this.#options.bridge();
      const text = (await bridge?.transcribe(await open.stop()))?.trim();
      if (!this.#disposed && text !== undefined && text !== "") {
        this.#options.onText(text);
      }
    } catch (failure) {
      if (!this.#disposed) this.#options.onError(messageOf(failure));
    } finally {
      if (!this.#disposed) this.#change("idle");
    }
  }

  #change(next: DictationState): void {
    this.#phase = next;
    this.#options.onState(next);
  }

  #stopTimer(): void {
    if (this.#timer !== undefined) {
      clearInterval(this.#timer);
      this.#timer = undefined;
    }
  }
}

/** The mic and its shortcuts: recorded in the page, transcribed by the Mac. */
export function useDictation(
  onText: (text: string) => void,
  deps: DictationDeps = {},
) {
  const bridge = (deps.bridge ?? desktopBridge)();
  const start = deps.startRecording ?? startRecording;
  const limitMs = deps.limitMs ?? defaultLimitMs;
  const available = useDictationAvailability(bridge);
  const [state, setState] = useState<DictationState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | undefined>(undefined);
  const dictation = useRef<Dictation | undefined>(undefined);
  const bridgeRef = useRef(bridge);
  const startRef = useRef(start);
  const limitRef = useRef(limitMs);
  const availableRef = useRef(available);
  const textRef = useRef(onText);
  bridgeRef.current = bridge;
  startRef.current = start;
  limitRef.current = limitMs;
  availableRef.current = available;
  textRef.current = onText;

  useEffect(() => {
    dictation.current = new Dictation({
      bridge: () => bridgeRef.current,
      start: () => startRef.current(),
      limitMs: limitRef.current,
      available: () => availableRef.current,
      onState: setState,
      onSeconds: setSeconds,
      onError: setError,
      onText: (text) => textRef.current(text),
    });
    return () => {
      dictation.current?.dispose();
      dictation.current = undefined;
    };
  }, []);

  const toggle = useCallback(() => dictation.current?.toggle(), []);
  const cancel = useCallback(() => dictation.current?.cancel(), []);

  useEffect(() => {
    if (bridge === undefined) return;
    return bridge.onDictate(toggle);
  }, [bridge, toggle]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancel]);

  return { available, state, seconds, error, toggle, cancel };
}
