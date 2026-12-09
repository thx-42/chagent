import { eq } from "drizzle-orm";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { machine } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createDevicePairing, type DevicePairing } from "./device-pairing.ts";
import { createMachineLinks, type MachineLinks } from "./machine-links.ts";

const now = new Date("2026-12-08T10:00:00Z");
const codeShape = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
const body = { name: "MacBook", os: "macOS 26", arch: "arm64" } as const;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let links: MachineLinks;
let pairing: DevicePairing;
let clock: Date;

beforeEach(async () => {
  database = await createTestDatabase();
  clock = new Date(now);
  links = createMachineLinks({
    db: database.db,
    localToken: "local-token",
    logger: pino({ level: "silent" }),
  });
  pairing = createDevicePairing({
    db: database.db,
    links,
    now: () => clock,
  });
});

afterEach(async () => {
  await database.cleanup();
});

function refusalOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code ?? "";
  }
  return "";
}

test("a code has the readable shape and lives ten minutes", () => {
  const opened = pairing.open();

  expect(opened.code).toMatch(codeShape);
  expect(opened.expiresAt.getTime()).toBe(now.getTime() + 10 * 60_000);
});

test("redeeming a code creates an offline device machine and its token", () => {
  const { code } = pairing.open();

  const paired = pairing.redeem({ code, ...body });

  const row = database.db
    .select()
    .from(machine)
    .where(eq(machine.id, paired.machineId))
    .get();
  expect(row).toMatchObject({
    name: "MacBook",
    kind: "device",
    state: "offline",
  });
  expect(links.machineOfToken(paired.token)).toBe(paired.machineId);
});

test("a code serves one computer only", () => {
  const { code } = pairing.open();
  pairing.redeem({ code, ...body });

  expect(refusalOf(() => pairing.redeem({ code, ...body }))).toBe(
    "PAIRING_INVALID",
  );
});

test("an expired code is refused", () => {
  const { code } = pairing.open();
  clock = new Date(now.getTime() + 11 * 60_000);

  expect(refusalOf(() => pairing.redeem({ code, ...body }))).toBe(
    "PAIRING_INVALID",
  );
});

test("a code typed in lowercase without the dash works", () => {
  const { code } = pairing.open();

  const paired = pairing.redeem({
    code: code.toLowerCase().replace("-", ""),
    ...body,
  });

  expect(paired.machineId).not.toBe("");
});

test("more than ten failures lock the minute, even for a good code", () => {
  const { code } = pairing.open();
  for (let tries = 0; tries < 11; tries += 1) {
    expect(
      refusalOf(() => pairing.redeem({ code: "ZZZZ-ZZZZ", ...body })),
    ).toBe("PAIRING_INVALID");
  }

  expect(refusalOf(() => pairing.redeem({ code, ...body }))).toBe(
    "PAIRING_LOCKED",
  );
});
