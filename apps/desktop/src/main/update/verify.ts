import { createHash, createPublicKey, verify } from "node:crypto";
import { createReadStream } from "node:fs";

/** The SHA-256 of a file, read as a stream: archives are 130 MB. */
export async function sha256Of(path: string): Promise<Buffer> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path))
    hash.update(chunk as Buffer);
  return hash.digest();
}

/**
 * An update is installed only if its archive's SHA-256 is signed by our
 * ed25519 key (D-199): the release signs the digest, the app holds the key.
 */
export async function signedByUs(
  archive: string,
  signatureBase64: string,
  publicKeyPem: string,
): Promise<boolean> {
  const digest = await sha256Of(archive);
  const signature = Buffer.from(signatureBase64.trim(), "base64");
  if (signature.length !== 64) return false;
  return verify(null, digest, createPublicKey(publicKeyPem), signature);
}
