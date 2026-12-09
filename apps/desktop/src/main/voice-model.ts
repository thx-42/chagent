import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

/** Parakeet TDT 0.6 B v3, int8, as sherpa-onnx publishes it (D-197). */
export const parakeet = {
  url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2",
  sha256: "1495e91b59d7fc53ddca91f3431758ec99f8fa253fdb0e1e851be0f72b14b0f9",
  archiveBytes: 487_211_443,
  /** What it takes once unpacked. */
  bytes: 670_000_000,
  folder: "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8",
} as const;

export class VoiceInstallError extends Error {
  readonly reason: "download" | "checksum" | "extract";

  constructor(reason: "download" | "checksum" | "extract", detail: string) {
    super(`dictation model ${reason}: ${detail}`);
    this.reason = reason;
  }
}

/** Where the unpacked model lives: `<voice>/parakeet-v3`. */
export const modelDir = (voiceDir: string) => join(voiceDir, "parakeet-v3");

export async function modelInstalled(voiceDir: string): Promise<boolean> {
  const found = await stat(join(modelDir(voiceDir), "tokens.txt")).catch(
    () => undefined,
  );
  return found !== undefined;
}

type Source = { url: string; sha256: string; folder: string };

/** Downloads while hashing: the archive is unpacked only if its SHA-256 matches. */
async function download(
  source: Source,
  file: string,
  onBytes: (done: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(source.url, { signal }).catch(
    (error: unknown) => {
      throw new VoiceInstallError("download", String(error));
    },
  );
  if (!response.ok || response.body === null) {
    throw new VoiceInstallError("download", `HTTP ${response.status}`);
  }
  const hash = createHash("sha256");
  let done = 0;
  const count = new Transform({
    transform(chunk: Buffer, _encoding, next) {
      hash.update(chunk);
      done += chunk.length;
      onBytes(done);
      next(null, chunk);
    },
  });
  await pipeline(
    Readable.fromWeb(response.body),
    count,
    createWriteStream(file),
    { signal },
  ).catch((error: unknown) => {
    throw new VoiceInstallError("download", String(error));
  });
  if (hash.digest("hex") !== source.sha256) {
    throw new VoiceInstallError(
      "checksum",
      "the archive is not the expected one",
    );
  }
}

/**
 * Installs the model into `voiceDir`, replacing nothing until it is whole:
 * download, check, unpack aside, then move into place.
 */
export async function installModel(
  voiceDir: string,
  onBytes: (done: number) => void,
  signal: AbortSignal,
  source: Source = parakeet,
): Promise<void> {
  await mkdir(voiceDir, { recursive: true });
  const archive = join(voiceDir, "download.tar.bz2");
  const unpacked = join(voiceDir, "unpacking");
  await rm(unpacked, { recursive: true, force: true });
  try {
    await download(source, archive, onBytes, signal);
    await mkdir(unpacked);
    await promisify(execFile)("tar", ["-xjf", archive, "-C", unpacked]).catch(
      (error: unknown) => {
        throw new VoiceInstallError("extract", String(error));
      },
    );
    const inside = join(unpacked, source.folder);
    if (!(await readdir(inside)).includes("tokens.txt")) {
      throw new VoiceInstallError("extract", "tokens.txt is missing");
    }
    await rm(join(inside, "test_wavs"), { recursive: true, force: true });
    await rm(modelDir(voiceDir), { recursive: true, force: true });
    await rename(inside, modelDir(voiceDir));
  } finally {
    await rm(archive, { force: true });
    await rm(unpacked, { recursive: true, force: true });
  }
}

export async function removeModel(voiceDir: string): Promise<void> {
  await rm(modelDir(voiceDir), { recursive: true, force: true });
}
