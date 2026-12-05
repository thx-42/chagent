import {
  type AgentDelegate,
  type ComputerControlInput,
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
import type { createVault } from "../vault/vault.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";
import { workspaceComputerIds } from "./workspace-computers.ts";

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

type Vault = ReturnType<typeof createVault>;

/** The computer an agent uses, else the one it used last, else the first. */
export function agentComputer(
  db: Database,
  computers: Computers,
  agent: { memberId: string; workspaceId: string },
): string | null {
  const { leases } = computers;
  const known = workspaceComputerIds(db, agent.workspaceId);
  const wanted = leases.heldBy(agent.memberId) ?? leases.lastOf(agent.memberId);
  if (wanted !== undefined && known.includes(wanted)) return wanted;
  return known[0] ?? null;
}

async function status(
  db: Database,
  computers: Computers | undefined,
  agent: ReturnType<typeof agentOf>,
): Promise<ComputerStatus> {
  const { header } = await readAgentFile(agent.filePath);
  const computerId = computers ? agentComputer(db, computers, agent) : null;
  const held = computers?.leases.heldBy(agent.memberId);
  return {
    available: computers !== undefined,
    enabled: header.computer === true,
    access: header.access ?? "full",
    computerId,
    state: computers && computerId ? computers.stateOf(computerId) : "absent",
    takenOver:
      computers && computerId ? computers.takenOver(computerId) : false,
    using: held !== undefined && held === computerId,
    waiting: computers?.leases.waiting(agent.memberId) ?? false,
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

export async function controlComputer(
  service: Computers,
  computerId: string,
  action: ComputerControlInput["action"],
): Promise<void> {
  if (action === "take" || action === "give") {
    service.takeOver(computerId, action === "take");
  } else {
    await service.control(computerId, action);
  }
}

export function requireComputers(computers: Computers | undefined): Computers {
  if (computers) return computers;
  throw new AppError("NO_SPAWNER", "api:errors.noSpawner");
}

/** An agent's computer: its power-zone settings, and on / off / reset. */
export function computerRoutes(
  db: Database,
  vault: Vault,
  computers: Computers | undefined,
) {
  return new Hono<SessionEnv>()
    .get("/agents/:id/computer", async (context) => {
      const agent = agentOf(db, context.var.userId, context.req.param("id"));
      return context.json(await status(db, computers, agent));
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
          await grantBrowser(db, vault, agent.workspaceId, agent.filePath);
        }
        // Without the right, the agent's next actions are refused.
        return context.json(await status(db, computers, agent));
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
        const computerId = agentComputer(db, service, agent);
        if (computerId === null) {
          throw new AppError("NO_COMPUTER", "computers:errors.noComputer");
        }
        await controlComputer(service, computerId, action);
        return context.json(await status(db, computers, agent));
      },
    );
}
