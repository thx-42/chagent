import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** How long a viewer may load the files of the version it was handed. */
const lifetimeMs = 12 * 60 * 60 * 1000;

const payloadSchema = z.union([
  z.tuple([
    z.uuid(),
    z.coerce.number().int().positive(),
    z.coerce.number().int().positive(),
    z.literal("public"),
  ]),
  z.tuple([
    z.uuid(),
    z.coerce.number().int().positive(),
    z.coerce.number().int().positive(),
  ]),
]);

export type FileGrant = {
  artifactId: string;
  version: number;
  /** Handed out by the public page: good only while the artifact is public. */
  public?: boolean;
};

function signature(key: Buffer, payload: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

/**
 * The part of a file address that grants a version for a while (D-120): in
 * the path, so a page's relative links keep it, and no cookie is needed.
 */
export function signFiles(
  key: Buffer,
  grant: FileGrant,
  now = Date.now(),
): string {
  const expires = Math.ceil((now + lifetimeMs) / 1000);
  const payload = Buffer.from(
    `${grant.artifactId}.${grant.version}.${expires}${grant.public ? ".public" : ""}`,
  ).toString("base64url");
  return `${payload}.${signature(key, payload)}`;
}

/** The version a token grants, or undefined when forged or expired. */
export function verifyFiles(
  key: Buffer,
  token: string,
  now = Date.now(),
): FileGrant | undefined {
  const [payload, given, extra] = token.split(".");
  if (!payload || !given || extra !== undefined) return undefined;
  const expected = Buffer.from(signature(key, payload));
  const received = Buffer.from(given);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return undefined;
  }
  const parsed = payloadSchema.safeParse(
    Buffer.from(payload, "base64url").toString().split("."),
  );
  if (!parsed.success) return undefined;
  const [artifactId, version, expires, audience] = parsed.data;
  if (expires * 1000 <= now) return undefined;
  return { artifactId, version, ...(audience && { public: true }) };
}
