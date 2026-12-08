import { Writable } from "node:stream";
import {
  defaultLocale,
  type MachineDescription,
  projectSchema,
  type SpawnerRequest,
  type SpawnerResult,
  workspaceSchema,
} from "@chagent/shared";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import type { SpawnerLink } from "../computers/link.ts";
import { translate } from "../i18n/i18n.ts";
import { instanceAdminId } from "../machines/admin.ts";
import {
  ensureLocalMachine,
  refreshLocalMachine,
} from "../machines/local-machine.ts";
import { personWithItem } from "../safe/testing-items.ts";
import { createSignedInApp } from "./testing.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

const gibibyte = 1024 ** 3;
const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 8,
  memoryBytes: 16 * gibibyte,
  diskBytes: 500 * gibibyte,
  dockerVersion: "27.3.1",
  gvisor: true,
  lanIsolated: true,
  isolation: "container",
};
const secretValue = "sk_test_51HxQ9Kumo";
const errorSchema = z.object({ code: z.string(), message: z.string() });

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let requests: LinkRequest[];
let logs: string;

beforeEach(async () => {
  requests = [];
  logs = "";
  const link: Pick<SpawnerLink, "request" | "connected"> = {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      requests.push(request);
      const answer =
        request.type === "machine.describe"
          ? description
          : request.type === "machine.usage"
            ? { cpuPercent: 5, memoryUsedBytes: gibibyte, diskUsedBytes: 0 }
            : { state: "running" };
      return answer as SpawnerResult<R["type"]>;
    },
  };
  const memory = new Writable({
    write(chunk, _encoding, done) {
      logs += String(chunk);
      done();
    },
  });
  server = await createSignedInApp({
    links: { of: () => link as SpawnerLink },
    logger: pino({ level: "info" }, memory),
  });
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
  await refreshLocalMachine(server.db, link);
});

afterEach(async () => {
  await server.cleanup();
});

/** A stopped project whose variables are `variables`. */
async function projectWith(variables: Record<string, string>) {
  const workspaceId = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  const base = `/api/workspaces/${workspaceId}/projects`;
  const created = projectSchema.parse(
    await (
      await server.browser.post(base, {
        name: "kumo-web",
        machineId: "local",
        source: { kind: "empty" },
        size: "medium",
      })
    ).json(),
  );
  const patched = await server.browser.get(`${base}/${created.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ variables }),
  });
  expect(patched.status).toBe(200);
  return { workspaceId, start: `${base}/${created.id}/start` };
}

test("starts the container with the variables opened in the starter's vault", async () => {
  const { workspaceId, start } = await projectWith({
    STRIPE_KEY: "{{vault:stripe-test}}",
  });
  personWithItem(
    { db: server.db, crypto: server.vault },
    {
      workspaceId,
      userId: instanceAdminId(server.db) ?? "",
      name: "stripe-test",
      fields: { kind: "secret", genre: "token", value: secretValue },
    },
  );

  const response = await server.browser.post(start, {});

  expect(response.status).toBe(200);
  expect(requests.find((r) => r.type === "project.start")).toMatchObject({
    env: { STRIPE_KEY: secretValue },
  });
  expect(logs).toContain("STRIPE_KEY");
  expect(logs).not.toContain(secretValue);
});

test("refuses to start when a variable's item is missing, naming it", async () => {
  const { start } = await projectWith({ DATABASE_URL: "{{vault:neon}}" });

  const response = await server.browser.post(start, {});

  expect(response.status).toBe(409);
  const error = errorSchema.parse(await response.json());
  expect(error.code).toBe("PROJECT_VARIABLE_MISSING");
  expect(error.message).toContain("DATABASE_URL");
  expect(requests.some((r) => r.type === "project.start")).toBe(false);
});
