import type { Health } from "@chagent/shared";
import { getConnInfo } from "@hono/node-server/conninfo";
import { type Context, Hono } from "hono";
import type { Auth } from "./auth/auth.ts";
import type { Setup } from "./auth/setup.ts";
import { setupRoutes } from "./auth/setup-routes.ts";
import type { TrustProxy } from "./env.ts";
import { withClientIp } from "./http/client-ip.ts";
import { securityHeaders } from "./http/security-headers.ts";

function remoteAddress(context: Context): string | undefined {
  // No socket when the app is called in process, without the Node server.
  if (!context.env || !("incoming" in context.env)) return undefined;
  return getConnInfo(context).remote.address;
}

export function createApp({
  auth,
  setup,
  trustProxy = { kind: "none" },
}: {
  auth: Auth;
  setup: Setup;
  trustProxy?: TrustProxy;
}) {
  const app = new Hono();
  app.use(securityHeaders);
  app.get("/api/health", (context) =>
    context.json({ status: "ok", name: "chagent" } satisfies Health),
  );
  app.on(["GET", "POST"], "/api/auth/*", (context) =>
    auth.handler(
      withClientIp(context.req.raw, trustProxy, remoteAddress(context)),
    ),
  );
  return app.route("/", setupRoutes(setup));
}
