import type { HostInput, SpawnerResult } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { machine } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { MachineLinks } from "../machines/machine-links.ts";

/** The person at the Mac has two minutes to answer (D-198). */
const consentMs = 2 * 60_000;

export type MacStart = {
  agent: string;
  workspace: string;
  title: string;
  goal: string;
};

/** The first linked Mac whose chagent-node runs inside the app, and is online. */
function hostMachine(input: {
  db: Database;
  links: Pick<MachineLinks, "of">;
}): string | undefined {
  const devices = input.db
    .select({ id: machine.id })
    .from(machine)
    .where(eq(machine.kind, "device"))
    .all();
  return devices.find((row) => input.links.of(row.id).host())?.id;
}

/**
 * The screen of the Mac app linked to this instance (D-198): one session per
 * agent's turn, opened with the person's consent at the Mac.
 */
export function createMacScreen(input: {
  db: Database;
  links: Pick<MachineLinks, "of">;
  logger?: Logger | undefined;
}) {
  /** The open session of each agent, by its member id. */
  const sessions = new Map<string, { sessionId: string; machineId: string }>();

  function sessionOf(agentMemberId: string) {
    const session = sessions.get(agentMemberId);
    if (session === undefined) {
      throw new AppError("MAC_NO_SESSION", "runs:mac.noSession");
    }
    return { ...session, link: input.links.of(session.machineId) };
  }

  async function start(
    agentMemberId: string,
    sessionId: string,
    asked: MacStart,
  ): Promise<SpawnerResult<"host.session.open">> {
    const machineId = hostMachine(input);
    if (machineId === undefined) {
      throw new AppError("MAC_OFFLINE", "runs:mac.offline");
    }
    await stop(agentMemberId);
    const answer = await input.links.of(machineId).request({
      type: "host.session.open",
      sessionId,
      ...asked,
      timeoutMs: consentMs,
    });
    if (answer.granted) sessions.set(agentMemberId, { sessionId, machineId });
    return answer;
  }

  async function stop(agentMemberId: string): Promise<void> {
    const session = sessions.get(agentMemberId);
    if (session === undefined) return;
    sessions.delete(agentMemberId);
    const link = input.links.of(session.machineId);
    if (!link.connected()) return;
    await link.request({
      type: "host.session.close",
      sessionId: session.sessionId,
    });
  }

  return {
    /** A linked Mac can share its screen now. */
    available: () => hostMachine(input) !== undefined,
    start,
    stop,
    async screenshot(agentMemberId: string) {
      const { link, sessionId } = sessionOf(agentMemberId);
      return link.request({ type: "host.screenshot", sessionId });
    },
    async act(agentMemberId: string, action: HostInput): Promise<void> {
      const { link, sessionId } = sessionOf(agentMemberId);
      await link.request({ type: "host.input", sessionId, input: action });
    },
    /** The agent's turn is over: so is its screen session. */
    turnEnded(agentMemberId: string): void {
      void stop(agentMemberId).catch((error: unknown) =>
        input.logger?.warn(
          { err: error, agentMemberId },
          "the screen session could not be closed: the Mac ends it after 30 minutes",
        ),
      );
    },
  };
}

export type MacScreen = ReturnType<typeof createMacScreen>;
