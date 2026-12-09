import {
  createServer,
  type IncomingHttpHeaders,
  request,
  type Server,
} from "node:http";
import { type AddressInfo, connect } from "node:net";
import { pino } from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import { createScreenRelay } from "../computers/screen-relay.ts";
import { createPreview } from "./preview.ts";

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

const page =
  "<!doctype html><html><head><title>App</title></head><body>hi</body></html>";
const seen: IncomingHttpHeaders[] = [];
let upstream: Server;
let front: Server;
let sockets: WebSocketServer;
let upstreamPort = 0;
let frontPort = 0;
let preview: ReturnType<typeof createPreview>;

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
}

/** The dev server of the project: a page, a redirect and a WebSocket echo. */
function startUpstream(): Server {
  const server = createServer((req, res) => {
    seen.push(req.headers);
    if (req.url === "/go") {
      res.writeHead(302, { location: `http://localhost:${upstreamPort}/next` });
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(page);
  });
  sockets = new WebSocketServer({ server });
  sockets.on("connection", (socket, req) => {
    seen.push(req.headers);
    socket.on("message", (data) => socket.send(`echo ${String(data)}`));
  });
  return server;
}

/** What the spawner does, without Docker: one TCP connection per session. */
const relay = createScreenRelay();
const links = {
  of: () => ({
    request: async (message: { sessionId: string; port: number }) => {
      const socket = connect(message.port, "127.0.0.1");
      relay.join(message.sessionId, {
        send: (data) => socket.write(data),
        close: () => socket.end(),
      });
      socket.on("data", (data: Buffer) =>
        relay.fromSpawner(message.sessionId, new Uint8Array(data)),
      );
      socket.on("close", () => relay.end(message.sessionId));
      return {};
    },
  }),
};

function get(path: string, host: string, cookie?: string): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { host };
    if (cookie !== undefined) headers.cookie = cookie;
    const req = request(
      { host: "127.0.0.1", port: frontPort, path, headers },
      (res) => {
        let body = "";
        res.on("data", (chunk: Buffer) => {
          body += chunk.toString();
        });
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

/** Opens a preview and goes through its entry address: the cookie it sets. */
async function enter(): Promise<{ host: string; cookie: string }> {
  const opened = preview.open({
    userId: "u1",
    workspaceId: "w1",
    projectId: "p1",
    machineId: "local",
    port: upstreamPort,
  });
  const url = new URL(opened.url);
  const reply = await get(`${url.pathname}${url.search}`, url.host);
  expect(reply.status).toBe(302);
  const cookie = String(reply.headers["set-cookie"]).split(";")[0] ?? "";
  return { host: url.host, cookie };
}

beforeAll(async () => {
  upstream = startUpstream();
  upstreamPort = await listen(upstream);
  front = createServer((_req, res) => res.end("chagent"));
  frontPort = await listen(front);
  preview = createPreview({
    links,
    relay,
    logger: pino({ level: "silent" }),
    origin: new URL("http://localhost:3000"),
    domain: "localhost",
    port: frontPort,
  });
  preview.attach(front);
});

afterAll(() => {
  sockets.close();
  upstream.close();
  front.close();
});

describe("project preview", () => {
  it("serves the project's page with the bridge, on its own host", async () => {
    const { host, cookie } = await enter();
    const reply = await get("/", host, `${cookie}; theme=dark`);
    expect(reply.status).toBe(200);
    expect(reply.body).toContain('<script src="/__chagent/bridge.js"');
    expect(reply.body).toContain("<body>hi</body>");
    expect(reply.headers["content-security-policy"]).toBe(
      "frame-ancestors http://localhost:3000",
    );
    const headers = seen.at(-1);
    expect(headers?.host).toBe(`localhost:${upstreamPort}`);
    expect(headers?.cookie).toBe("theme=dark");
  });

  it("refuses a request without the cookie or with a used entry", async () => {
    const opened = preview.open({
      userId: "u2",
      workspaceId: "w1",
      projectId: "p1",
      machineId: "local",
      port: upstreamPort,
    });
    const url = new URL(opened.url);
    expect((await get("/", url.host)).status).toBe(403);
    await get(`${url.pathname}${url.search}`, url.host);
    const again = await get(`${url.pathname}${url.search}`, url.host);
    expect(again.status).toBe(403);
  });

  it("leaves other hosts to chagent and serves the bridge for chagent only", async () => {
    expect((await get("/", `localhost:${frontPort}`)).body).toBe("chagent");
    const { host, cookie } = await enter();
    const bridge = await get("/__chagent/bridge.js", host, cookie);
    expect(bridge.body).toContain('"http://localhost:3000"');
  });

  it("turns a redirect to the dev server into a local one", async () => {
    const { host, cookie } = await enter();
    const reply = await get("/go", host, cookie);
    expect(reply.status).toBe(302);
    expect(reply.headers.location).toBe("/next");
  });

  it("relays WebSockets, as the dev server's origin", async () => {
    const { host, cookie } = await enter();
    const socket = new WebSocket(`ws://127.0.0.1:${frontPort}/hmr`, {
      headers: { host, cookie, origin: `http://${host}` },
    });
    const answer = await new Promise<string>((resolve, reject) => {
      socket.on("open", () => socket.send("ping"));
      socket.on("message", (data) => resolve(String(data)));
      socket.on("error", reject);
    });
    socket.close();
    expect(answer).toBe("echo ping");
    expect(seen.at(-1)?.origin).toBe(`http://localhost:${upstreamPort}`);
  });
});

it("the pages of chagent are told which origins they may frame: any preview, on the serving port", () => {
  expect(preview.frameSource()).toBe(`http://*.localhost:${frontPort}`);
});
