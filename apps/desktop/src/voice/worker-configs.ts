import { join } from "node:path";
import type { LocalDictationModel } from "@chagent/shared";

const common = { numThreads: 2, provider: "cpu" } as const;

/** sherpa-onnx's recognizer settings for each dictation model of the catalog. */
export function recognizerConfig(
  model: LocalDictationModel,
  dir: string,
  language: string,
): unknown {
  const featConfig = { sampleRate: 16_000, featureDim: 80 };
  if (model === "parakeet-v3") {
    return {
      featConfig,
      modelConfig: {
        ...common,
        transducer: {
          encoder: join(dir, "encoder.int8.onnx"),
          decoder: join(dir, "decoder.int8.onnx"),
          joiner: join(dir, "joiner.int8.onnx"),
        },
        tokens: join(dir, "tokens.txt"),
        modelType: "nemo_transducer",
      },
    };
  }
  if (model === "canary-180m") {
    // Canary knows four languages; anything else is heard as English.
    const lang = ["en", "es", "de", "fr"].includes(language) ? language : "en";
    return {
      featConfig,
      modelConfig: {
        ...common,
        canary: {
          encoder: join(dir, "encoder.int8.onnx"),
          decoder: join(dir, "decoder.int8.onnx"),
          srcLang: lang,
          tgtLang: lang,
          usePnc: 1,
        },
        tokens: join(dir, "tokens.txt"),
      },
    };
  }
  return {
    featConfig,
    modelConfig: {
      ...common,
      whisper: {
        encoder: join(dir, "turbo-encoder.int8.onnx"),
        decoder: join(dir, "turbo-decoder.int8.onnx"),
        language,
        task: "transcribe",
      },
      tokens: join(dir, "turbo-tokens.txt"),
    },
  };
}

/** Supertonic 3's files, as its archive lays them out. */
export function ttsConfig(dir: string): unknown {
  return {
    model: {
      ...common,
      supertonic: {
        durationPredictor: join(dir, "duration_predictor.int8.onnx"),
        textEncoder: join(dir, "text_encoder.int8.onnx"),
        vectorEstimator: join(dir, "vector_estimator.int8.onnx"),
        vocoder: join(dir, "vocoder.int8.onnx"),
        ttsJson: join(dir, "tts.json"),
        unicodeIndexer: join(dir, "unicode_indexer.bin"),
        voiceStyle: join(dir, "voice.bin"),
      },
    },
    maxNumSentences: 1,
  };
}
