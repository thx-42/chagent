import type { AddressInfo } from "node:net";
import { type Duplex, PassThrough } from "node:stream";
import { afterEach, describe, expect, test, vi } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { relayProcess } from "./process.ts";

type Relay = {
  client: WebSocket;
  server: WebSocket;
  wss: WebSocketServer;
};

const relays: Relay[] = [];
const streams: Duplex[] = [];

async function startRelay(): Promise<Relay> {
  const wss = new WebSocketServer({ port: 0 });
  await new Promise<void>((resolve) => wss.once("listening", () => resolve()));
  const { port } = wss.address() as AddressInfo;
  const connected = new Promise<WebSocket>((resolve) =>
    wss.once("connection", (socket) => resolve(socket)),
  );
  const client = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise<void>((resolve) => client.once("open", () => resolve()));
  const relay = { client, server: await connected, wss };
  relays.push(relay);
  return relay;
}

function startStream(): PassThrough {
  const stream = new PassThrough();
  stream.resume();
  streams.push(stream);
  return stream;
}

function frameText(data: WebSocket.RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString();
  if (Buffer.isBuffer(data)) return data.toString();
  return Buffer.from(new Uint8Array(data)).toString();
}

afterEach(async () => {
  for (const stream of streams.splice(0)) stream.destroy();
  await Promise.all(
    relays.splice(0).map(async ({ client, server, wss }) => {
      client.terminate();
      server.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }),
  );
});

describe("process relay frames", () => {
  test("writes a binary socket frame on the stream", async () => {
    const relay = await startRelay();
    const stream = startStream();
    relayProcess(stream, relay.client, () => {});
    const received: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => received.push(chunk));

    relay.server.send(Buffer.from("stdin"));

    await vi.waitFor(() =>
      expect(Buffer.concat(received).toString()).toBe("stdin"),
    );
  });

  test("sends stdout as binary frames and stderr as text frames", async () => {
    const relay = await startRelay();
    const stream = startStream();
    relayProcess(stream, relay.client, (source, stdout, stderr) => {
      source.on("data", (chunk: Buffer) => {
        if (chunk[0] === 0x02) stderr.write(chunk.subarray(1));
        else stdout.write(chunk);
      });
    });
    const frames: { binary: boolean; text: string }[] = [];
    relay.server.on("message", (data, binary) => {
      frames.push({ binary, text: frameText(data) });
    });

    stream.write(Buffer.from("out"));
    await vi.waitFor(() =>
      expect(frames).toContainEqual({ binary: true, text: "out" }),
    );

    stream.write(Buffer.concat([Buffer.from([0x02]), Buffer.from("err")]));
    await vi.waitFor(() =>
      expect(frames).toContainEqual({ binary: false, text: "err" }),
    );
  });

  test("cuts a long stderr chunk into text frames of 4000 characters", async () => {
    const relay = await startRelay();
    const stream = startStream();
    relayProcess(stream, relay.client, (source, _stdout, stderr) => {
      source.on("data", (chunk: Buffer) => stderr.write(chunk));
    });
    const frames: string[] = [];
    relay.server.on("message", (data, binary) => {
      if (!binary) frames.push(frameText(data));
    });

    stream.write(Buffer.from("x".repeat(4500)));

    await vi.waitFor(() => expect(frames).toHaveLength(2));
    expect(frames.map((frame) => frame.length)).toEqual([4000, 500]);
  });
});

describe("process relay lifecycle", () => {
  test("closes the socket when the process stream ends", async () => {
    const relay = await startRelay();
    const stream = startStream();
    relayProcess(stream, relay.client, () => {});
    const closed = new Promise<number>((resolve) =>
      relay.server.once("close", (code) => resolve(code)),
    );

    stream.end();

    expect(await closed).toBe(1000);
  });

  test("ends the stream when the socket closes", async () => {
    const relay = await startRelay();
    const stream = startStream();
    relayProcess(stream, relay.client, () => {});

    relay.server.close();

    await vi.waitFor(() => expect(stream.writableEnded).toBe(true));
  });
});
