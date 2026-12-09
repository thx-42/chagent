import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import type { GitCredentialAsk } from "@chagent/shared";
import { expect, test, vi } from "vitest";
import { createGitBridges, type Relay } from "./git-bridge.ts";

/** A relay made of two streams, standing for the `docker exec`. */
function fakeRelay() {
  const input = new PassThrough();
  const output = new PassThrough();
  const written: unknown[] = [];
  createInterface({ input }).on("line", (line) =>
    written.push(JSON.parse(line)),
  );
  const relay: Relay = { input, output, close: () => output.end() };
  return { relay, output, written };
}

function setup() {
  const relays: ReturnType<typeof fakeRelay>[] = [];
  const logs: string[] = [];
  const asks: GitCredentialAsk[] = [];
  const git = createGitBridges({
    open: async () => {
      const relay = fakeRelay();
      relays.push(relay);
      return relay.relay;
    },
    log: (message) => logs.push(message),
    restartDelayMs: 10,
    maxRestarts: 2,
  });
  git.attach((ask) => {
    asks.push(ask);
    return true;
  });
  return { git, relays, logs, asks };
}

const ask = {
  askId: "a1",
  protocol: "https",
  host: "github.com",
  path: "teo/kumo-web.git",
  command: "git push",
};

test("an ask of the relay goes to the server, the answer back to the relay", async () => {
  const { git, relays, logs, asks } = setup();
  git.start("kumo");
  await vi.waitFor(() => expect(relays).toHaveLength(1));
  const relay = relays[0];
  relay?.output.write("not json\n");
  relay?.output.write(`${JSON.stringify(ask)}\n`);
  await vi.waitFor(() => expect(asks).toHaveLength(1));
  expect(asks[0]).toEqual({
    type: "git.credential.ask",
    projectId: "kumo",
    ...ask,
  });
  expect(logs).toEqual(['Invalid line from the Git relay of "kumo", ignored.']);
  const credential = { username: "x-access-token", password: "tok" };
  git.answer("kumo", "a1", credential);
  await vi.waitFor(() =>
    expect(relay?.written).toEqual([{ askId: "a1", credential }]),
  );
  expect(logs.join(" ")).not.toContain("tok");
});

test("without a server, an ask is refused at once", async () => {
  const { git, relays } = setup();
  git.attach(undefined);
  git.start("kumo");
  await vi.waitFor(() => expect(relays).toHaveLength(1));
  relays[0]?.output.write(`${JSON.stringify(ask)}\n`);
  await vi.waitFor(() =>
    expect(relays[0]?.written).toEqual([{ askId: "a1", credential: null }]),
  );
});

test("a relay that stops is restarted a few times, none once stopped", async () => {
  const { git, relays, logs } = setup();
  git.start("kumo");
  await vi.waitFor(() => expect(relays).toHaveLength(1));
  relays[0]?.output.end();
  await vi.waitFor(() => expect(relays).toHaveLength(2));
  relays[1]?.output.end();
  await vi.waitFor(() => expect(relays).toHaveLength(3));
  relays[2]?.output.end();
  await vi.waitFor(() => expect(logs.at(-1)).toContain("given up"));
  expect(() => git.answer("kumo", "a1", null)).toThrow(/no Git relay/);

  git.start("kumo");
  await vi.waitFor(() => expect(relays).toHaveLength(4));
  git.stop("kumo");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(relays).toHaveLength(4);
});
