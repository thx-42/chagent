import type { SpawnerRequest } from "@chagent/shared";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { machine } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createMachineLinks } from "../machines/machine-links.ts";
import { authorize } from "../permissions/authorize.ts";
import { createMacScreen } from "./mac-screen.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let received: SpawnerRequest[];

beforeEach(async () => {
  database = await createTestDatabase();
  received = [];
  const now = new Date();
  database.db
    .insert(machine)
    .values({
      id: "mac",
      name: "MacBook",
      kind: "device",
      state: "online",
      updatedAt: now,
      createdAt: now,
    })
    .run();
});

afterEach(async () => {
  await database.cleanup();
});

/** The Mac's chagent-node on the other end of the link: it says hello, then answers. */
function linkedMac(host: boolean, granted = true) {
  const links = createMachineLinks({
    db: database.db,
    localToken: "local-token",
    logger: pino({ level: "silent" }),
  });
  const attached = links.of("mac").attach({
    send: (data) => {
      const request = JSON.parse(data) as SpawnerRequest;
      received.push(request);
      const result =
        request.type === "host.session.open"
          ? { granted, app: granted ? "Numbers" : null }
          : request.type === "host.screenshot"
            ? { png: "iVBORw0KGgo", width: 1280, height: 800 }
            : {};
      queueMicrotask(() =>
        attached.message(JSON.stringify({ id: request.id, ok: true, result })),
      );
    },
    close: () => undefined,
  });
  attached.message(
    JSON.stringify({ type: "hello", version: 1, computers: [], host }),
  );
  return createMacScreen({ db: database.db, links });
}

const asked = {
  agent: "Pixel",
  workspace: "Maison",
  title: "Factures",
  goal: "Remplir les factures de novembre",
};

test("an agent gets the screen the person allowed, and loses it when its turn ends", async () => {
  const mac = linkedMac(true);
  expect(mac.available()).toBe(true);
  expect(await mac.start("pixel", "run-1", asked)).toEqual({
    granted: true,
    app: "Numbers",
  });
  expect(await mac.screenshot("pixel")).toMatchObject({ width: 1280 });
  await mac.act("pixel", { kind: "type", text: "84,20" });
  mac.turnEnded("pixel");
  await new Promise((done) => setTimeout(done, 10));
  expect(received.map((request) => request.type)).toEqual([
    "host.session.open",
    "host.screenshot",
    "host.input",
    "host.session.close",
  ]);
  // The person has two minutes to answer at the Mac.
  expect(received[0]).toMatchObject({ goal: asked.goal, timeoutMs: 120_000 });
  await expect(mac.screenshot("pixel")).rejects.toMatchObject({
    code: "MAC_NO_SESSION",
  });
});

test("a refusal opens nothing", async () => {
  const mac = linkedMac(true, false);
  expect(await mac.start("pixel", "run-1", asked)).toEqual({
    granted: false,
    app: null,
  });
  await expect(mac.screenshot("pixel")).rejects.toMatchObject({
    code: "MAC_NO_SESSION",
  });
});

test("a chagent-node outside the Mac app has no screen to offer", () => {
  expect(linkedMac(false).available()).toBe(false);
});

test("the screen needs the computer power, and no plan may use it", () => {
  const base = {
    actorMemberId: "a",
    targetMemberId: "a",
    action: "computer.host" as const,
  };
  const powers = { computer: true } as Parameters<
    typeof authorize
  >[0]["powers"];
  expect(authorize({ ...base, powers })).toBe("allow");
  expect(authorize({ ...base, powers, planning: true })).toBe("deny");
  expect(authorize({ ...base, powers: undefined })).toBe("deny");
});
