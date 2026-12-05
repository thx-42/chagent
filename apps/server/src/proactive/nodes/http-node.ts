import { httpOriginIsLiteral, type WorkflowNode } from "@chagent/shared";
import { AppError } from "../../errors.ts";
import { fillWithSecrets } from "../workflow-graph.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";

type HttpNode = Extract<WorkflowNode, { type: "http" }>;

export type HttpNodeDeps = {
  /** Resolves one `{{vault:name}}` of the workspace into its value. */
  resolveSecret: (workspaceId: string, ref: string) => string;
  /** Hides every known secret value in a text. */
  mask: (text: string) => string;
  /** Defaults to the global fetch. */
  fetch?: typeof fetch;
};

const maxBody = 100_000;
const timeoutMs = 30_000;

function fillHeaders(
  run: NodeRun<HttpNode>,
  resolve: (ref: string) => string,
): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(run.node.config.headers)) {
    headers.set(name, fillWithSecrets(value, run.values, resolve));
  }
  if (!headers.has("user-agent")) headers.set("user-agent", "chagent");
  return headers;
}

/** A network failure keeps the filled URL, before its secrets are replaced. */
function failed(url: string, cause: unknown): AppError {
  return new AppError("HTTP_NODE_FAILED", "runs:errors.httpNodeFailed", {
    params: { url },
    cause,
  });
}

/** Calls the URL; any status is a result, only a network failure is an error. */
export async function runHttpNode(
  deps: HttpNodeDeps,
  run: NodeRun<HttpNode>,
): Promise<NodeOutcome> {
  const { config } = run.node;
  if (!httpOriginIsLiteral(config.url)) {
    throw new AppError("HTTP_NODE_ORIGIN", "runs:errors.httpNodeOrigin");
  }
  // The line kept on failure shows the values, never the secrets.
  const filledUrl = run.fill(config.url);
  const resolve = (ref: string) => deps.resolveSecret(run.workspaceId, ref);
  const url = fillWithSecrets(config.url, run.values, resolve);
  const headers = fillHeaders(run, resolve);
  const body =
    config.body === undefined
      ? undefined
      : fillWithSecrets(config.body, run.values, resolve);
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const signal = AbortSignal.any([run.signal, AbortSignal.timeout(timeoutMs)]);
  let response: Response;
  let text: string;
  try {
    response = await fetchImpl(url, {
      method: config.method,
      headers,
      signal,
      ...(body === undefined ? {} : { body }),
    });
    text = await response.text();
  } catch (cause) {
    throw failed(filledUrl, cause);
  }
  return {
    status: "done",
    output: {
      status: String(response.status),
      body: deps.mask(text.slice(0, maxBody)),
    },
  };
}
