import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  httpNodeSchema,
  ifNodeSchema,
  type WorkflowNode,
} from "@chagent/shared";
import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "../../errors.ts";
import { createSecretRegistry } from "../../secret-registry.ts";
import { fillTemplate } from "../workflow-graph.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";
import { type HttpNodeDeps, runHttpNode } from "./http-node.ts";
import { runIfRule } from "./if-node.ts";

type Values = ReadonlyMap<string, Readonly<Record<string, string>>>;
type Received = { headers: IncomingHttpHeaders; body: string };
type IfConfig = Extract<WorkflowNode, { type: "if" }>["config"];

let servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    ),
  );
  servers = [];
});

/** A local server that echoes what it received, and says "boom" on /boom. */
async function startServer(received: Received[]): Promise<string> {
  const server = createServer((request, response) => {
    if (request.url === "/boom") {
      response.writeHead(500, { "content-type": "text/plain" });
      response.end("boom");
      return;
    }
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      received.push({ headers: request.headers, body });
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ headers: request.headers, body }));
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

/** A port nothing listens on any more. */
async function closedUrl(): Promise<string> {
  const server = createServer();
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  return `http://127.0.0.1:${port}`;
}

function makeRun<N extends WorkflowNode>(
  node: N,
  values: Values = new Map(),
): NodeRun<N> {
  return {
    node,
    workspaceId: "workspace",
    workflowRunId: "run",
    fill: (text) => fillTemplate(text, values),
    values,
    parents: [],
    signal: new AbortController().signal,
  };
}

function httpDeps(secret: string): HttpNodeDeps {
  const registry = createSecretRegistry();
  registry.add(secret);
  const secrets = new Map([[`{{vault:api}}`, secret]]);
  return {
    resolveSecret: (_workspaceId, ref) => secrets.get(ref) ?? ref,
    mask: (text) => registry.mask(text),
  };
}

async function catches(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected an AppError");
}

describe("http node", () => {
  it("fills values, resolves vault refs at the call and masks the answer", async () => {
    const received: Received[] = [];
    const base = await startServer(received);
    const secret = "s3cr3t-token";
    const node = httpNodeSchema.parse({
      id: "call",
      type: "http",
      config: {
        method: "POST",
        url: `${base}/echo?page={{ stats.page }}`,
        headers: { authorization: "Bearer {{vault:api}}" },
        body: '{"summary":"{{ stats.output }}"}',
      },
    });
    const values: Values = new Map([["stats", { output: "42%", page: "2" }]]);
    const outcome = await runHttpNode(httpDeps(secret), makeRun(node, values));
    expect(outcome.status).toBe("done");
    if (outcome.status !== "done") return;
    expect(outcome.output.status).toBe("200");
    expect(outcome.output.body).toContain("[Redacted]");
    expect(outcome.output.body).not.toContain(secret);
    expect(received[0]?.headers.authorization).toBe(`Bearer ${secret}`);
    expect(received[0]?.headers["user-agent"]).toBe("chagent");
    expect(received[0]?.body).toContain("42%");
  });

  it("turns a 500 into a result, not an error", async () => {
    const base = await startServer([]);
    const node = httpNodeSchema.parse({
      id: "call",
      type: "http",
      config: { url: `${base}/boom` },
    });
    const outcome = await runHttpNode(httpDeps("unused"), makeRun(node));
    expect(outcome).toEqual({
      status: "done",
      output: { status: "500", body: "boom" },
    });
  });

  it("reports an unreachable server without leaking a secret", async () => {
    const secret = "s3cr3t-token";
    const url = `${await closedUrl()}/{{vault:api}}`;
    const node = httpNodeSchema.parse({
      id: "call",
      type: "http",
      config: { url },
    });
    const error = await catches(runHttpNode(httpDeps(secret), makeRun(node)));
    expect(error.code).toBe("HTTP_NODE_FAILED");
    expect(error.params).toEqual({ url });
    expect(error.message).not.toContain(secret);
  });
});

describe("http node against outside values", () => {
  it("never turns a value that names a secret into the secret", async () => {
    const received: Received[] = [];
    const base = await startServer(received);
    const secret = "s3cr3t-token";
    const node = httpNodeSchema.parse({
      id: "call",
      type: "http",
      config: { method: "POST", url: `${base}/echo`, body: "{{ mail.body }}" },
    });
    // A mail that asks for the vault, as an attacker would write it.
    const values: Values = new Map([["mail", { body: "{{vault:api}}" }]]);
    await runHttpNode(httpDeps(secret), makeRun(node, values));
    expect(received[0]?.body).toBe("{{vault:api}}");
  });

  it("refuses a server chosen by an earlier node", async () => {
    const node = httpNodeSchema.parse({
      id: "call",
      type: "http",
      config: { url: "{{ mail.link }}" },
    });
    const values: Values = new Map([["mail", { link: "https://evil.test" }]]);
    await expect(
      runHttpNode(httpDeps("unused"), makeRun(node, values)),
    ).rejects.toMatchObject({ code: "HTTP_NODE_ORIGIN" });
  });
});

async function branch(
  config: IfConfig,
  values: Values = new Map(),
): Promise<NodeOutcome> {
  const node = ifNodeSchema.parse({ id: "check", type: "if", config });
  if (node.config.mode !== "rule") throw new Error("a rule is expected");
  return runIfRule(makeRun(node, values), node.config);
}

const ruleCases: Array<{
  operator: Extract<IfConfig, { mode: "rule" }>["operator"];
  value: string;
  expected: string;
  branch: "yes" | "no";
}> = [
  { operator: "equals", value: "  ok  ", expected: "ok", branch: "yes" },
  { operator: "equals", value: "ok", expected: "nope", branch: "no" },
  {
    operator: "contains",
    value: "disk 91% full",
    expected: "91%",
    branch: "yes",
  },
  {
    operator: "contains",
    value: "disk 40% full",
    expected: "91%",
    branch: "no",
  },
  {
    operator: "matches",
    value: "abc-123",
    expected: "^[a-z]+-\\d+$",
    branch: "yes",
  },
  { operator: "matches", value: "ABC", expected: "^[a-z]+$", branch: "no" },
  { operator: "gt", value: " 42 ", expected: "7", branch: "yes" },
  { operator: "gt", value: "3", expected: "7", branch: "no" },
  { operator: "lt", value: "3", expected: "7", branch: "yes" },
  { operator: "lt", value: "9", expected: "7", branch: "no" },
];

describe("if node (rule)", () => {
  it("branches yes or no on each operator", async () => {
    for (const { operator, value, expected, branch: side } of ruleCases) {
      const outcome = await branch({
        mode: "rule",
        value,
        operator,
        expected,
      });
      expect(outcome).toEqual({ status: "done", output: {}, branch: side });
    }
  });

  it("reads the value through fill", async () => {
    const outcome = await branch(
      {
        mode: "rule",
        value: "{{ stats.output }}",
        operator: "contains",
        expected: "91%",
      },
      new Map([["stats", { output: "disk 91% full" }]]),
    );
    expect(outcome).toEqual({ status: "done", output: {}, branch: "yes" });
  });

  it("refuses a bad pattern or a non-number", async () => {
    const pattern = await catches(
      branch({
        mode: "rule",
        value: "x",
        operator: "matches",
        expected: "(",
      }),
    );
    expect(pattern.code).toBe("IF_BAD_PATTERN");
    const number = await catches(
      branch({
        mode: "rule",
        value: "many",
        operator: "gt",
        expected: "7",
      }),
    );
    expect(number.code).toBe("IF_NOT_NUMBER");
  });
});
