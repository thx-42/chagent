import type { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { AppError } from "../errors.ts";
import { createPreviewAccess, type PreviewTarget } from "./preview-access.ts";
import { previewLabelOf, previewOriginOf } from "./preview-host.ts";
import { createPreviewProxy } from "./preview-proxy.ts";
import type { TunnelDeps } from "./tunnel.ts";

type Listener = (...args: unknown[]) => void;

/**
 * Sends a preview's requests and upgrades to the proxy, before Hono and its
 * WebSockets see them; everything else goes on to the listeners already there.
 */
function routeByHost(
  server: EventEmitter,
  labelOf: (request: IncomingMessage) => string | undefined,
  proxy: ReturnType<typeof createPreviewProxy>,
): void {
  const requests = server.listeners("request") as Listener[];
  const upgrades = server.listeners("upgrade") as Listener[];
  server.removeAllListeners("request");
  server.removeAllListeners("upgrade");
  server.on("request", (request: IncomingMessage, response: ServerResponse) => {
    const label = labelOf(request);
    if (label !== undefined) return proxy.web(label, request, response);
    for (const listener of requests) listener.call(server, request, response);
  });
  server.on(
    "upgrade",
    (request: IncomingMessage, socket: Duplex, head: Buffer) => {
      const label = labelOf(request);
      if (label !== undefined)
        return proxy.upgrade(label, request, socket, head);
      for (const listener of upgrades)
        listener.call(server, request, socket, head);
    },
  );
}

/**
 * A project's preview (D-170): its own origin, `p-<label>.<domain>`, relayed
 * to a port of the project. Without a domain, opening one is refused.
 */
export function createPreview(
  deps: TunnelDeps & {
    origin: URL;
    domain: string | undefined;
    /** Where previews are served when it differs from chagent's (dev: Vite). */
    port: number | undefined;
  },
) {
  const access = createPreviewAccess();
  const proxy = createPreviewProxy({ ...deps, access });
  const publicOrigin = new URL(deps.origin);
  if (deps.port !== undefined) publicOrigin.port = String(deps.port);
  const { domain } = deps;
  return {
    /** The address that lets this person in, for one minute. */
    open(target: PreviewTarget): { url: string; origin: string } {
      if (domain === undefined) {
        throw new AppError(
          "PREVIEW_UNAVAILABLE",
          "projects:errors.previewUnavailable",
        );
      }
      const { label, enterToken } = access.open(target);
      const origin = previewOriginOf(publicOrigin.href, domain, label);
      const url = new URL("/__chagent/enter", origin);
      url.searchParams.set("t", enterToken);
      return { url: url.href, origin };
    },
    /**
     * What a page of chagent's must allow to frame any preview, as a CSP
     * source: `http://*.localhost:8787`. Undefined without a domain.
     */
    frameSource(): string | undefined {
      if (domain === undefined) return undefined;
      const { protocol, port } = publicOrigin;
      return `${protocol}//*.${domain}${port === "" ? "" : `:${port}`}`;
    },
    attach(server: EventEmitter): void {
      if (domain === undefined) return;
      routeByHost(
        server,
        (request) => previewLabelOf(request.headers.host, domain),
        proxy,
      );
    },
  };
}

export type Preview = ReturnType<typeof createPreview>;
