import {
  type AgentDelegate,
  type ComputerStatus,
  computerControlSchema,
  computerSettingsSchema,
  delegateSettingsSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { loadAgentForUser } from "../agents/create-agent.ts";
import type { Computers } from "../computers/service.ts";
import type { Database } from "../db/database.ts";
import { member } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { grantBrowser } from "../mcp/grants.ts";
import { providerTargets } from "../runs/call-view.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

export function agentOf(db: Database, userId: string, agentId: string) {
  const row = loadAgentForUser(db, userId, agentId);
  const self = db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.agentId, row.id))
    .get();
  if (!self) throw new AppError("NOT_FOUND", "agents:errors.agentNotFound");
  return { ...row, memberId: self.id };
}

async function status(
  computers: Computers | undefined,
  agent: ReturnType<typeof agentOf>,
): Promise<ComputerStatus> {
  const { header } = await readAgentFile(agent.filePath);
  return {
    available: computers !== undefined,
    enabled: header.computer === true,
    access: header.access ?? "full",
    state: computers?.stateOf(agent.memberId) ?? "absent",
    takenOver: computers?.takenOver(agent.memberId) ?? false,
  };
}

/** A sub-agent only runs on a provider of the workspace, named once. */
function assertProviders(
  db: Database,
  workspaceId: string,
  delegates: AgentDelegate[],
): void {
  const known = new Set(
    providerTargets(db, workspaceId).map((entry) => entry.name),
  );
  for (const { provider } of delegates) {
    if (!known.delete(provider)) {
      throw new AppError("UNKNOWN_PROVIDER", "runs:errors.providerGone", {
        params: { name: provider },
      });
    }
  }
}

function requireComputers(computers: Computers | undefined): Computers {
  if (computers) return computers;
  throw new AppError("NO_SPAWNER", "api:errors.noSpawner");
}

/** An agent's computer: its power-zone settings, and on / off / reset. */
export function computerRoutes(db: Database, computers: Computers | undefined) {
  return new Hono<SessionEnv>()
    .get("/agents/:id/computer", async (context) => {
      const agent = agentOf(db, context.var.userId, context.req.param("id"));
      return context.json(await status(computers, agent));
    })
    .put(
      "/agents/:id/computer",
      jsonBody(computerSettingsSchema),
      async (context) => {
        const agent = agentOf(db, context.var.userId, context.req.param("id"));
        const { enabled, access } = context.req.valid("json");
        if (enabled) requireComputers(computers);
        const file = await readAgentFile(agent.filePath);
        const { computer: _computer, access: _access, ...rest } = file.header;
        const header = {
          ...rest,
          ...(enabled && { computer: true as const }),
          ...(access === "ask" && { access }),
        };
        await writeAgentFile(agent.filePath, { ...file, header });
        // A new computer comes with its browser, ticked.
        if (enabled && file.header.computer !== true) {
          await grantBrowser(db, agent.workspaceId, agent.filePath);
        }
        // Taking the computer away deletes it, files included.
        if (!enabled) await computers?.control(agent.memberId, "remove");
        return context.json(await status(computers, agent));
      },
    )
    .put(
      "/agents/:id/delegates",
      jsonBody(delegateSettingsSchema),
      async (context) => {
        const agent = agentOf(db, context.var.userId, context.req.param("id"));
        const { delegates } = context.req.valid("json");
        assertProviders(db, agent.workspaceId, delegates);
        const file = await readAgentFile(agent.filePath);
        const { delegates: _previous, ...rest } = file.header;
        const header = {
          ...rest,
          ...(delegates.length > 0 && { delegates }),
        };
        await writeAgentFile(agent.filePath, { ...file, header });
        return context.json({ delegates });
      },
    )
    .post(
      "/agents/:id/computer/control",
      jsonBody(computerControlSchema),
      async (context) => {
        const agent = agentOf(db, context.var.userId, context.req.param("id"));
        const { action } = context.req.valid("json");
        const service = requireComputers(computers);
        if (action === "take" || action === "give") {
          service.takeOver(agent.memberId, action === "take");
        } else {
          await service.control(agent.memberId, action);
        }
        return context.json(await status(computers, agent));
      },
    );
}
