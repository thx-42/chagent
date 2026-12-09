import { createHash, randomInt } from "node:crypto";
import type { DevicePair, DevicePaired } from "@chagent/shared";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { machine } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { MachineLinks } from "./machine-links.ts";

/** Crockford's base 32: no I, L, O or U, so a typed code is unambiguous. */
const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const codeLength = 8;
const codeLifetimeMs = 10 * 60_000;
const maxLiveCodes = 5;
const maxFailures = 10;
const failureWindowMs = 60_000;

export type DevicePairing = {
  /** A code to show to a computer, and when it stops working (D-174). */
  open(): { code: string; expiresAt: Date };
  /** Exchanges a code for a machine of kind "device" and its token. */
  redeem(input: DevicePair): DevicePaired;
};

export function createDevicePairing(input: {
  db: Database;
  links: Pick<MachineLinks, "issueToken">;
  now?: () => Date;
}): DevicePairing {
  const clock = input.now ?? (() => new Date());
  /** The code's hash, and when it expires: the code itself is never kept. */
  const live = new Map<string, number>();
  let windowStart: number | undefined;
  let failures = 0;

  function open(): { code: string; expiresAt: Date } {
    const now = clock();
    const expiresAt = new Date(now.getTime() + codeLifetimeMs);
    let code = randomCode();
    while (live.has(hashOf(code))) code = randomCode();
    if (live.size >= maxLiveCodes) {
      const oldest = live.keys().next().value;
      if (oldest !== undefined) live.delete(oldest);
    }
    live.set(hashOf(code), expiresAt.getTime());
    return { code: format(code), expiresAt };
  }

  function locked(nowMs: number): boolean {
    if (windowStart === undefined) return false;
    if (nowMs - windowStart < failureWindowMs) return failures > maxFailures;
    windowStart = undefined;
    failures = 0;
    return false;
  }

  function fail(nowMs: number): never {
    if (windowStart === undefined || nowMs - windowStart >= failureWindowMs) {
      windowStart = nowMs;
      failures = 0;
    }
    failures += 1;
    throw new AppError("PAIRING_INVALID", "api:errors.pairingInvalid");
  }

  function redeem(request: DevicePair): DevicePaired {
    const now = clock();
    const nowMs = now.getTime();
    if (locked(nowMs)) {
      throw new AppError("PAIRING_LOCKED", "api:errors.pairingLocked");
    }
    const hash = hashOf(normalize(request.code));
    const expiresAt = live.get(hash);
    if (expiresAt === undefined || expiresAt <= nowMs) {
      live.delete(hash);
      fail(nowMs);
    }
    // A code serves one computer only.
    live.delete(hash);
    windowStart = undefined;
    failures = 0;
    const id = newId();
    input.db
      .insert(machine)
      .values({
        id,
        name: request.name,
        kind: "device",
        state: "offline",
        updatedAt: now,
        createdAt: now,
      })
      .run();
    return { machineId: id, token: input.links.issueToken(id) };
  }

  return { open, redeem };
}

function randomCode(): string {
  let code = "";
  for (let index = 0; index < codeLength; index += 1) {
    code += alphabet[randomInt(alphabet.length)];
  }
  return code;
}

/** Uppercase, without dashes or spaces; O becomes 0, I and L become 1. */
function normalize(code: string): string {
  return code
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replaceAll("O", "0")
    .replaceAll("I", "1")
    .replaceAll("L", "1");
}

function format(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function hashOf(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}
