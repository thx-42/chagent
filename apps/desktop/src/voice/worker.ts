// The dictation process: Parakeet through sherpa-onnx, loaded on the first request (D-197).
import { createRequire } from "node:module";
import { join } from "node:path";
import { type TranscribeReply, transcribeRequestSchema } from "./worker-api.ts";

type Recognizer = {
  createStream(): {
    acceptWaveform(wave: { sampleRate: number; samples: Float32Array }): void;
  };
  decode(stream: ReturnType<Recognizer["createStream"]>): void;
  getResult(stream: ReturnType<Recognizer["createStream"]>): { text: string };
};
type Sherpa = { OfflineRecognizer: new (config: unknown) => Recognizer };

// A native module: required at run time, next to this bundle.
const sherpa = createRequire(__filename)("sherpa-onnx-node") as Sherpa;
const sampleRate = 16_000;
let loaded: { dir: string; recognizer: Recognizer } | undefined;

function recognizerOf(dir: string): Recognizer {
  if (loaded?.dir === dir) return loaded.recognizer;
  const recognizer = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate, featureDim: 80 },
    modelConfig: {
      transducer: {
        encoder: join(dir, "encoder.int8.onnx"),
        decoder: join(dir, "decoder.int8.onnx"),
        joiner: join(dir, "joiner.int8.onnx"),
      },
      tokens: join(dir, "tokens.txt"),
      numThreads: 2,
      provider: "cpu",
      modelType: "nemo_transducer",
    },
  });
  loaded = { dir, recognizer };
  return recognizer;
}

process.parentPort.on("message", (event) => {
  const request = transcribeRequestSchema.safeParse(event.data);
  if (!request.success) return;
  const { id, modelDir, samples } = request.data;
  let reply: TranscribeReply;
  try {
    const recognizer = recognizerOf(modelDir);
    const stream = recognizer.createStream();
    stream.acceptWaveform({ sampleRate, samples });
    recognizer.decode(stream);
    reply = { id, ok: true, text: recognizer.getResult(stream).text.trim() };
  } catch (error) {
    reply = { id, ok: false, error: String(error) };
  }
  process.parentPort.postMessage(reply);
});
