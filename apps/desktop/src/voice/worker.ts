// The voice process: dictation and reading through sherpa-onnx, each model loaded on first use (D-197, D-200).
import { createRequire } from "node:module";
import type { LocalDictationModel } from "@chagent/shared";
import {
  type VoiceReply,
  type VoiceRequest,
  voiceRequestSchema,
} from "./worker-api.ts";
import { recognizerConfig, ttsConfig } from "./worker-configs.ts";

type Stream = {
  acceptWaveform(wave: { sampleRate: number; samples: Float32Array }): void;
};
type Recognizer = {
  createStream(): Stream;
  decode(stream: Stream): void;
  getResult(stream: Stream): { text: string };
};
type Tts = {
  generate(request: {
    text: string;
    generationConfig: unknown;
    enableExternalBuffer: boolean;
  }): {
    samples: Float32Array<ArrayBuffer>;
    sampleRate: number;
  };
};
type Sherpa = {
  OfflineRecognizer: new (config: unknown) => Recognizer;
  OfflineTts: new (config: unknown) => Tts;
  GenerationConfig: new (options: unknown) => unknown;
};

// A native module: required at run time, next to this bundle.
const sherpa = createRequire(__filename)("sherpa-onnx-node") as Sherpa;
const sampleRate = 16_000;
/** One of each at a time: the 8 GB Macs this runs on cannot hold more. */
let recognizer: { key: string; value: Recognizer } | undefined;
let tts: { key: string; value: Tts } | undefined;

function recognizerOf(
  model: LocalDictationModel,
  dir: string,
  language: string,
): Recognizer {
  const key = `${model}:${dir}:${language}`;
  if (recognizer?.key !== key) {
    recognizer = {
      key,
      value: new sherpa.OfflineRecognizer(
        recognizerConfig(model, dir, language),
      ),
    };
  }
  return recognizer.value;
}

function ttsOf(dir: string): Tts {
  if (tts?.key !== dir) {
    tts = { key: dir, value: new sherpa.OfflineTts(ttsConfig(dir)) };
  }
  return tts.value;
}

function run(request: VoiceRequest): VoiceReply {
  if (request.kind === "transcribe") {
    const { model, modelDir, language, samples } = request;
    const engine = recognizerOf(model, modelDir, language);
    const stream = engine.createStream();
    stream.acceptWaveform({ sampleRate, samples });
    engine.decode(stream);
    return {
      id: request.id,
      ok: true,
      text: engine.getResult(stream).text.trim(),
    };
  }
  const audio = ttsOf(request.modelDir).generate({
    text: request.text,
    // Electron refuses buffers lent by a native module: sherpa copies them.
    enableExternalBuffer: false,
    generationConfig: new sherpa.GenerationConfig({
      sid: request.speaker,
      speed: request.speed,
      numSteps: 8,
      extra: { lang: request.language },
    }),
  });
  return {
    id: request.id,
    ok: true,
    samples: audio.samples,
    sampleRate: audio.sampleRate,
  };
}

process.parentPort.on("message", (event) => {
  const request = voiceRequestSchema.safeParse(event.data);
  if (!request.success) return;
  let reply: VoiceReply;
  try {
    reply = run(request.data);
  } catch (error) {
    reply = { id: request.data.id, ok: false, error: String(error) };
  }
  process.parentPort.postMessage(reply);
});
