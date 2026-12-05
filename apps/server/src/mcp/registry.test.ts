import { createServer, type Server } from "node:http";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTestDatabase } from "../db/testing.ts";
import { searchRegistry, syncRegistry } from "./registry.ts";

const logger = pino({ level: "silent" });

const remote = {
  name: "acme/weather",
  description: "Global forecasts and alerts",
  title: "Weather",
  version: "1.0.0",
  remotes: [
    { type: "streamable-http", url: "https://weather.example.test/mcp" },
  ],
};

const npmServer = {
  name: "acme/database",
  description: "Runs SQL queries on a local file",
  title: "Database",
  version: "2.0.0",
  packages: [
    {
      registryType: "npm",
      identifier: "@acme/database-mcp",
      transport: { type: "stdio" },
    },
  ],
};

const ociOnly = {
  name: "acme/image",
  description: "Only ships a container image",
  version: "1.0.0",
  packages: [
    {
      registryType: "oci",
      identifier: "ghcr.io/acme/mcp",
      transport: { type: "stdio" },
    },
  ],
};

const firstPage = {
  servers: [
    { server: remote },
    { server: ociOnly },
    { server: { name: "acme/broken" } },
  ],
  metadata: { nextCursor: "page2", count: 3 },
};

const secondPage = {
  servers: [{ server: npmServer }],
  metadata: { count: 1 },
};

type Page = {
  servers: unknown[];
  metadata: { nextCursor?: string; count: number };
};

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let http: Server;
let baseUrl: string;
let pages: { first: Page; second: Page };
let failSecond: boolean;
let agents: Array<string | undefined>;

beforeEach(async () => {
  database = await createTestDatabase();
  pages = { first: firstPage, second: secondPage };
  failSecond = false;
  agents = [];
  http = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    agents.push(request.headers["user-agent"]);
    const second = url.searchParams.get("cursor") === "page2";
    if (second && failSecond) {
      response.writeHead(500).end();
      return;
    }
    const body = second ? pages.second : pages.first;
    response
      .writeHead(200, { "content-type": "application/json" })
      .end(JSON.stringify(body));
  });
  await new Promise<void>((done) => http.listen(0, "127.0.0.1", done));
  const address = http.address();
  if (!address || typeof address === "string") throw new Error("no address");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((done, fail) =>
    http.close((error) => (error ? fail(error) : done())),
  );
  await database.cleanup();
});

function sync() {
  return syncRegistry(database.db, { baseUrl, logger });
}

test("saves installable servers and skips OCI images and unreadable entries", async () => {
  expect(await sync()).toEqual({ saved: 2, removed: 0 });
  expect(agents).toEqual(["chagent", "chagent"]);

  const weather = searchRegistry(database.db, "weath");
  expect(weather).toEqual([
    {
      name: "acme/weather",
      title: "Weather",
      description: remote.description,
      version: remote.version,
      install: "remote",
      publisher: "acme",
    },
  ]);
  expect(searchRegistry(database.db, "runs sql")).toMatchObject([
    { name: "acme/database", install: "npm" },
  ]);
  expect(searchRegistry(database.db, "container image")).toEqual([]);
});

test("treats percent signs literally instead of matching everything", async () => {
  await sync();
  expect(searchRegistry(database.db, "%")).toEqual([]);
});

test("deletes entries the registry no longer lists", async () => {
  await sync();
  pages.first = {
    ...firstPage,
    servers: firstPage.servers.slice(1),
  };
  expect(await sync()).toEqual({ saved: 1, removed: 1 });
  expect(searchRegistry(database.db, "weather")).toEqual([]);
  expect(searchRegistry(database.db, "database")).toHaveLength(1);
});

test("keeps the local copy when a later page fails", async () => {
  await sync();
  failSecond = true;
  await expect(sync()).rejects.toThrow(/500/);
  expect(searchRegistry(database.db, "database")).toHaveLength(1);
});

test("stores a registry larger than one SQL statement can hold", async () => {
  const servers = Array.from({ length: 7000 }, (_, index) => ({
    server: { ...remote, name: `acme/server-${index}` },
  }));
  pages = { ...pages, first: { servers, metadata: { count: 7000 } } };
  await expect(sync()).resolves.toEqual({ saved: 7000, removed: 0 });
  await expect(sync()).resolves.toEqual({ saved: 7000, removed: 0 });
});
