import { expect, test } from "vitest";
import { createScreenRelay } from "./screen-relay.ts";

function end() {
  const got: string[] = [];
  let closed = false;
  return {
    got,
    closed: () => closed,
    send: (data: Uint8Array<ArrayBuffer>) =>
      void got.push(Buffer.from(data).toString()),
    close: () => {
      closed = true;
    },
  };
}

const bytes = (text: string) => new Uint8Array(Buffer.from(text));

test("passes bytes both ways, keeping what came before the spawner", () => {
  const relay = createScreenRelay();
  const browser = end();
  const spawner = end();
  const id = relay.open(browser);
  relay.fromBrowser(id, bytes("RFB hello"));
  expect(relay.join(id, spawner)).toBe(true);
  relay.fromSpawner(id, bytes("RFB 003.008"));
  relay.fromBrowser(id, bytes("key"));
  expect(spawner.got).toEqual(["RFB hello", "key"]);
  expect(browser.got).toEqual(["RFB 003.008"]);
});

test("refuses a second spawner and an unknown session", () => {
  const relay = createScreenRelay();
  const id = relay.open(end());
  expect(relay.join(id, end())).toBe(true);
  expect(relay.join(id, end())).toBe(false);
  expect(relay.join("unknown", end())).toBe(false);
});

test("closes both ends together, and expires a session nobody joins", async () => {
  const relay = createScreenRelay(20);
  const browser = end();
  const spawner = end();
  const id = relay.open(browser);
  relay.join(id, spawner);
  relay.end(id);
  expect([browser.closed(), spawner.closed()]).toEqual([true, true]);
  const lonely = end();
  relay.open(lonely);
  await new Promise((done) => setTimeout(done, 50));
  expect(lonely.closed()).toBe(true);
});
