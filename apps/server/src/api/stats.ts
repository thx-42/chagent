import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import { agentUsage, threadStats } from "../runs/stats.ts";
import type { SessionEnv } from "./session.ts";

/** Figures for `/stats` and `/usage`, seen only by who asks (D-050). */
export function statsRoutes(db: Database) {
  return new Hono<SessionEnv>()
    .get("/threads/:id/stats", (context) =>
      context.json(
        threadStats(db, context.var.userId, context.req.param("id")),
      ),
    )
    .get("/agents/:id/usage", async (context) =>
      context.json(
        await agentUsage(db, context.var.userId, context.req.param("id")),
      ),
    );
}
