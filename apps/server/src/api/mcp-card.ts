import { applyMcpCardSchema, mcpCardSchema } from "@chagent/shared";
import { Hono } from "hono";
import { acceptMcpCard, type CardDeps } from "../mcp/card-flow.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** The MCP servers agents propose in a chat, as a human accepts them. */
export function mcpCardRoutes(deps: CardDeps) {
  return new Hono<SessionEnv>().post(
    "/messages/:id/mcp-card",
    jsonBody(applyMcpCardSchema),
    async (context) => {
      const card = await acceptMcpCard(deps, {
        userId: context.var.userId,
        messageId: context.req.param("id"),
        ...context.req.valid("json"),
      });
      return context.json(mcpCardSchema.parse(card), 201);
    },
  );
}
