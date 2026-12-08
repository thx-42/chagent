import { mkdtemp, rm, stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { loadDeviceConfig } from "./device-config.ts";
import { pairDevice, spawnerUrlOf } from "./pair-command.ts";

let home: string;
let server: Server;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "chagent-pair-"));
});

afterEach(async () => {
  server?.close();
  await rm(home, { recursive: true, force: true });
});

function serve(answer: { status: number; body: unknown }): Promise<string> {
  return new Promise((resolve) => {
    server = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        response.statusCode = answer.status;
        response.setHeader("content-type", "application/json");
        response.end(
          JSON.stringify(
            answer.status === 201
              ? { ...(answer.body as object), echo: body }
              : answer.body,
          ),
        );
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string")
        throw new Error("no port");
      resolve(`http://127.0.0.1:${address.port}`);
    });
  });
}

test("the spawner socket is derived from the server's address", () => {
  expect(spawnerUrlOf("https://chagent.example")).toBe(
    "wss://chagent.example/spawner",
  );
  expect(spawnerUrlOf("http://192.168.1.5:8787/x?y=1")).toBe(
    "ws://192.168.1.5:8787/spawner",
  );
  expect(() => spawnerUrlOf("ftp://host")).toThrow(/http/);
});

test("a good code leaves the token, readable by this user only", async () => {
  const address = await serve({
    status: 201,
    body: { machineId: "m1", token: "tok-123" },
  });

  const saved = await pairDevice({
    server: address,
    code: "ABCD-EFGH",
    name: "Mac de Teo",
    home,
  });

  expect(saved.token).toBe("tok-123");
  expect(await loadDeviceConfig(home)).toEqual(saved);
  const mode =
    (await stat(join(home, ".chagent-node", "device.json"))).mode & 0o777;
  expect(mode).toBe(0o600);
});

test("a refused code says so and saves nothing", async () => {
  const address = await serve({
    status: 400,
    body: {
      code: "PAIRING_INVALID",
      message: "Ce code d’appairage est inconnu ou expiré.",
    },
  });

  await expect(
    pairDevice({ server: address, code: "NOPE", home }),
  ).rejects.toThrow(/refused the pairing \(400\)/);
  expect(await loadDeviceConfig(home)).toBeUndefined();
});
