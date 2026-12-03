import type { Health } from "@chagent/shared";
import { Hono } from "hono";

export function createApp(): Hono {
  const app = new Hono();
  app.get("/api/health", (context) =>
    context.json({ status: "ok", name: "chagent" } satisfies Health),
  );
  return app;
}
