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

/** Reads a text with one of the Mac's voices, replacing whatever was being read. */
export function speakWithMac(
  text: string,
  voiceURI: string | null,
  rate: number,
  onEnd: () => void,
): void {
  const synth = synthesis();
  if (synth === undefined || typeof SpeechSynthesisUtterance === "undefined") {
    onEnd();
    return;
  }
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice =
    voiceURI === null
      ? undefined
      : synth.getVoices().find((candidate) => candidate.voiceURI === voiceURI);
  if (voice !== undefined) utterance.voice = voice;
  utterance.rate = rate;
  utterance.addEventListener("end", onEnd);
  utterance.addEventListener("error", onEnd);
  synth.speak(utterance);
}

export function stopMacVoice(): void {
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
