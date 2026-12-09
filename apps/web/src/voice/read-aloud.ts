import { z } from "zod";

/** Where the reading preferences live in this browser. */
export const READ_ALOUD_STORAGE_KEY = "chagent.readAloud";

export const readAloudRates = [1, 1.25, 1.5] as const;

export const readAloudSchema = z.object({
  /** The Mac voice's URI; null reads with the system's default voice. */
  voiceURI: z.string().nullable(),
  rate: z.union([z.literal(1), z.literal(1.25), z.literal(1.5)]),
  auto: z.boolean(),
});

export type ReadAloudSettings = z.infer<typeof readAloudSchema>;

export const defaultReadAloud: ReadAloudSettings = {
  voiceURI: null,
  rate: 1,
  auto: false,
};

/** The reading preferences; anything missing or unreadable means the defaults. */
export function loadReadAloud(): ReadAloudSettings {
  if (typeof localStorage === "undefined") return { ...defaultReadAloud };
  try {
    const stored = localStorage.getItem(READ_ALOUD_STORAGE_KEY);
    if (stored === null) return { ...defaultReadAloud };
    const parsed = readAloudSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : { ...defaultReadAloud };
  } catch {
    // Stored preferences are not worth failing over: start from the defaults.
    return { ...defaultReadAloud };
  }
}

export function saveReadAloud(settings: ReadAloudSettings): void {
  localStorage.setItem(READ_ALOUD_STORAGE_KEY, JSON.stringify(settings));
}

function synthesis(): SpeechSynthesis | undefined {
  if (typeof window === "undefined") return undefined;
  return window.speechSynthesis ?? undefined;
}

/** The voices installed on this Mac for a language such as "fr". */
export function macVoices(language: string): SpeechSynthesisVoice[] {
  const synth = synthesis();
  if (synth === undefined) return [];
  const prefix = language.toLowerCase();
  return synth
    .getVoices()
    .filter(
      (voice) =>
        voice.localService && voice.lang.toLowerCase().startsWith(prefix),
    )
    .sort((left, right) => left.name.localeCompare(right.name));
}

/** Resolves once the Mac has listed its voices, or after three seconds. */
export function whenVoicesReady(): Promise<void> {
  const synth = synthesis();
  if (synth === undefined || synth.getVoices().length > 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      synth.removeEventListener("voiceschanged", done);
      resolve();
    };
    timer = setTimeout(done, 3_000);
    synth.addEventListener("voiceschanged", done);
  });
}

/** Reads a text aloud, replacing whatever was being read. */
export function speak(
  text: string,
  settings: ReadAloudSettings,
  onEnd?: () => void,
): void {
  const synth = synthesis();
  if (synth === undefined || typeof SpeechSynthesisUtterance === "undefined") {
    onEnd?.();
    return;
  }
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice =
    settings.voiceURI === null
      ? undefined
      : synth
          .getVoices()
          .find((candidate) => candidate.voiceURI === settings.voiceURI);
  if (voice !== undefined) utterance.voice = voice;
  utterance.rate = settings.rate;
  if (onEnd !== undefined) utterance.addEventListener("end", onEnd);
  synth.speak(utterance);
}

export function stopSpeaking(): void {
  synthesis()?.cancel();
}

/** The readable text of a Markdown message: no markup, no code. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/~~~[\s\S]*?~~~/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`\n]*)`/g, "$1")
    .replace(/^ {0,3}#{1,6}\s+/gm, "")
    .replace(/^ {0,3}>\s?/gm, "")
    .replace(/^[ \t]*[-+*][ \t]+/gm, "")
    .replace(/\|/g, " ")
    .replace(/[*_~#]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
