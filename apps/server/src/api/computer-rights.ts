import { computerRightSchema } from "@chagent/shared";
import { Hono } from "hono";
import type { Computers } from "../computers/service.ts";
import { setComputerRight } from "../computers/set-rights.ts";
import type { Database } from "../db/database.ts";
import type { createVault } from "../vault/vault.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";
import {
  computerFor,
  listComputers,
  workspaceComputerIds,
} from "./workspace-computers.ts";

/** A human allows one agent one computer, or takes it back (D-107). */
export function computerRightRoutes(
  db: Database,
  vault: ReturnType<typeof createVault>,
  computers: Computers | undefined,
) {
  return new Hono<SessionEnv>().put(
    "/computers/:id/agents/:agentId",
    jsonBody(computerRightSchema),
    async (context) => {
      const row = computerFor(db, context.var.userId, context.req.param("id"));
      await setComputerRight(
        { db, vault, computers },
        {
          workspaceId: row.workspaceId,
          computerId: row.id,
          agentId: context.req.param("agentId"),
          allowed: context.req.valid("json").allowed,
          all: workspaceComputerIds(db, row.workspaceId),
        },
      );
      return context.json(await listComputers(db, computers, row.workspaceId));
    },
  );
}
