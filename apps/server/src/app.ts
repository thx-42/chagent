import type { Health } from "@chagent/shared";
import { Hono } from "hono";
import type { Auth } from "./auth/auth.ts";
import type { Setup } from "./auth/setup.ts";
import { setupRoutes } from "./auth/setup-routes.ts";

export function createApp({ auth, setup }: { auth: Auth; setup: Setup }) {
  const app = new Hono();
  app.get("/api/health", (context) =>
    context.json({ status: "ok", name: "chagent" } satisfies Health),
  );
  app.on(["GET", "POST"], "/api/auth/*", (context) =>
    auth.handler(context.req.raw),
  );
  return app.route("/", setupRoutes(setup));
}
