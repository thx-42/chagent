import type { AddressInfo } from "node:net";
import { type ServerType, serve } from "@hono/node-server";
import { Hono } from "hono";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import WebSocket from "ws";
import { machine } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import {
  createMachineLinks,
  type MachineLinks,
} from "../machines/machine-links.ts";
import { mountSpawner } from "./spawner-route.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let links: MachineLinks;
let http: ServerType;
let port = 0;
let tokenB = "";
let connects: string[] = [];

beforeEach(async () => {
  database = await createTestDatabase();
  const now = new Date();
  database.db
    .insert(machine)
    .values({
      id: "B",
      name: "B",
      kind: "ssh",
      state: "offline",
      updatedAt: now,
      createdAt: now,
    })
    .run();
  links = createMachineLinks({
    db: database.db,
    localToken: "local-token",
    logger: pino({ level: "silent" }),
    onConnect: (machineId) => connects.push(machineId),
  });
  connects = [];
  tokenB = links.issueToken("B");
  const app = new Hono();
  const sockets = mountSpawner(app, { links });
  http = serve({ fetch: app.fetch, port: 0 });
  sockets.injectWebSocket(http);
  await new Promise((done) => http.once("listening", done));
  port = (http.address() as AddressInfo).port;
});

afterEach(async () => {
  http.close();
  await database.cleanup();
});

function connect(token: string) {
  return new WebSocket(`ws://127.0.0.1:${port}/spawner`, {
    headers: { authorization: `Bearer ${token}` },
  });
}

test("attaches a spawner to the link of its own machine", async () => {
  const socket = connect(tokenB);
  await new Promise((done, fail) => {
    socket.once("open", done);
    socket.once("error", fail);
  });

  await expect.poll(() => links.of("B").connected()).toBe(true);
  expect(links.of("local").connected()).toBe(false);
  // The server asks it what it has at once, not at the next round.
  expect(connects).toEqual(["B"]);
  socket.close();
});

test("refuses an unknown token", async () => {
  const socket = connect("unknown-token");
  const status = await new Promise<number>((done) =>
    socket.once("unexpected-response", (_request, response) =>
      done(response.statusCode ?? 0),
    ),
  );

  expect(status).toBe(401);
  expect(links.of("B").connected()).toBe(false);
});
