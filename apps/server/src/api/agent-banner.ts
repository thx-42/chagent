import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import { removeAgentBanner, saveAgentBanner } from "../profile/banner.ts";
import { bannerLimit } from "./banner-limit.ts";
import type { SessionEnv } from "./session.ts";

export function agentBannerRoutes(db: Database, dataDir: string) {
  return new Hono<SessionEnv>()
    .put("/agents/:id/banner", bannerLimit, async (context) => {
      const bytes = new Uint8Array(await context.req.arrayBuffer());
      return context.json(
        await saveAgentBanner(
          db,
          dataDir,
          context.var.userId,
          context.req.param("id"),
          context.req.header("content-type") ?? "",
          bytes,
        ),
      );
    })
    .delete("/agents/:id/banner", async (context) =>
      context.json(
        await removeAgentBanner(
          db,
          dataDir,
          context.var.userId,
          context.req.param("id"),
        ),
      ),
    );
}
