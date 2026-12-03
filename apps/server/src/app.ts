import type { Health } from "@chagent/shared";
import { Hono } from "hono";
import type { Auth } from "./auth/auth.ts";

export function createApp({ auth }: { auth: Auth }): Hono {
  const app = new Hono();
  app.get("/api/health", (context) =>
    context.json({ status: "ok", name: "chagent" } satisfies Health),
  );
  app.on(["GET", "POST"], "/api/auth/*", (context) =>
    auth.handler(context.req.raw),
  );
  return app;
}
