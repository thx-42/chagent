import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { isNewer, updateIn } from "./release.ts";
import { sha256Of, signedByUs } from "./verify.ts";

let dir: string;
const ours = generateKeyPairSync("ed25519");
const theirs = generateKeyPairSync("ed25519");
const pem = ours.publicKey.export({ type: "spki", format: "pem" }).toString();

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "chagent-update-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** What the release does: sign the archive's SHA-256 with a key. */
async function signed(path: string, key = ours.privateKey) {
  return sign(null, await sha256Of(path), key).toString("base64");
}

test("only an archive signed by our key, unchanged, passes", async () => {
  const archive = join(dir, "chagent-mac-arm64.zip");
  await writeFile(archive, "the 1.4.1 app");
  const signature = await signed(archive);
  expect(await signedByUs(archive, signature, pem)).toBe(true);
  expect(
    await signedByUs(archive, await signed(archive, theirs.privateKey), pem),
  ).toBe(false);
  await writeFile(archive, "the 1.4.1 app, changed on the way");
  expect(await signedByUs(archive, signature, pem)).toBe(false);
  expect(await signedByUs(archive, "not a signature", pem)).toBe(false);
});

test("a newer release gives this Mac's archive and its signature", () => {
  const release = {
    tag_name: "v1.4.1",
    body: "Dictée deux fois plus rapide.",
    assets: ["arm64", "x64"].flatMap((arch) => [
      {
        name: `chagent-mac-${arch}.zip`,
        browser_download_url: `https://example.org/${arch}.zip`,
      },
      {
        name: `chagent-mac-${arch}.zip.sig`,
        browser_download_url: `https://example.org/${arch}.sig`,
      },
    ]),
  };
  expect(updateIn(release, "1.4.0", "arm64")).toEqual({
    version: "1.4.1",
    notes: "Dictée deux fois plus rapide.",
    archiveUrl: "https://example.org/arm64.zip",
    signatureUrl: "https://example.org/arm64.sig",
  });
  expect(updateIn(release, "1.4.1", "arm64")).toBeUndefined();
  expect(
    updateIn({ ...release, assets: [] }, "1.0.0", "arm64"),
  ).toBeUndefined();
  expect(isNewer("1.10.0", "1.9.9")).toBe(true);
  expect(isNewer("0.0.0-dev", "0.0.0")).toBe(false);
});
