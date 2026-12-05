import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { VapidKeys } from "@block65/webcrypto-web-push";
import { z } from "zod";
import { AppError } from "../errors.ts";

const vapidFileSchema = z.strictObject({
  subject: z.string().min(1),
  publicKey: z.string().min(1),
  privateKey: z.string().min(1),
});

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && "code" in error && error.code === code;

function unreadable(path: string, cause?: unknown): AppError {
  const options =
    cause === undefined ? { params: { path } } : { params: { path }, cause };
  return new AppError(
    "INVALID_VAPID_FILE",
    "common:errors.vapidFileUnreadable",
    options,
  );
}

async function createKeys(): Promise<{
  publicKey: string;
  privateKey: string;
}> {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const publicKey = Buffer.from(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  ).toString("base64url");
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  if (!jwk.d) {
    throw new AppError("VAPID_KEY_FAILED", "common:errors.vapidKeyFailed");
  }
  return { publicKey, privateKey: jwk.d };
}

/**
 * The server's Web Push identity: read from `vapid.json`, generated once on
 * first use. The subject is the server's origin (no e-mail address, D-081).
 */
export async function loadVapid(
  dataDir: string,
  origin: string,
): Promise<VapidKeys> {
  const path = join(dataDir, "vapid.json");
  let content: string;
  try {
    content = await readFile(path, "utf8");
  } catch (error) {
    if (!hasCode(error, "ENOENT")) throw error;
    const keys = await createKeys();
    await mkdir(dataDir, { recursive: true });
    await writeFile(
      path,
      `${JSON.stringify({ subject: origin, ...keys }, null, 2)}\n`,
      { mode: 0o600 },
    );
    content = await readFile(path, "utf8");
  }
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch (error) {
    throw unreadable(path, error);
  }
  const parsed = vapidFileSchema.safeParse(value);
  if (!parsed.success) throw unreadable(path, parsed.error);
  return {
    subject: origin,
    publicKey: parsed.data.publicKey,
    privateKey: parsed.data.privateKey,
  };
}
