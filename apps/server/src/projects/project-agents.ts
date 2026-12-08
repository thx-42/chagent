import type { Project } from "@chagent/shared";
import type { ComputerAccess } from "../computers/access.ts";
import { createLeases, type Leases } from "../computers/leases.ts";
import type { SpawnerLink } from "../computers/link.ts";
import { running } from "../computers/service.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import {
  type AgentEdits,
  changedLines,
  createAgentEdits,
} from "./agent-edits.ts";
import type { GitAccess } from "./git-access.ts";

type Link = Pick<SpawnerLink, "request" | "connected">;

type Deps = {
  db: Database;
  links: Pick<MachineLinks, "of">;
  /** Absent without a spawner: an agent's push then has no click to stand for. */
  gitAccess?: GitAccess | undefined;
};

const waitEnded = () =>
  new AppError("COMPUTER_WAIT_ENDED", "computers:errors.waitEnded");

/**
 * The project's environment as a computer, so that the computer's tools run
 * there unchanged. Each write is recorded with the lines it changed, against
 * the content read just before when there was one.
 */
function projectComputer(
  link: Link,
  projectId: string,
  onWrite: (path: string, before: string | undefined, after: string) => void,
): ComputerAccess {
  const seen = new Map<string, string>();
  return {
    exec: (_agent, { command, cwd, timeoutMs }) =>
      link.request({
        type: "project.exec",
        projectId,
        command,
        timeoutMs,
        ...(cwd !== undefined && { cwd }),
      }),
    async readFile(_agent, input) {
      const read = await link.request({
        type: "project.file.read",
        projectId,
        path: input.path,
        maxBytes: input.maxBytes,
      });
      seen.set(input.path, read.content);
      return read;
    },
    async writeFile(_agent, input) {
      const written = await link.request({
        type: "project.file.write",
        projectId,
        // Only these fields: the tool's input also names the project, and
        // the spawner refuses an unknown key without answering.
        path: input.path,
        content: input.content,
      });
      onWrite(input.path, seen.get(input.path), input.content);
      seen.set(input.path, input.content);
      return written;
    },
  };
}

/**
 * What agents need to work in projects (D-141): one agent at a time per
 * project, through the computers' lease and line (D-098), the link of the
 * project's machine, and the record of their writes.
 */
export function createProjectAgents(deps: Deps) {
  const leases = new Map<string, Leases>();
  const edits: AgentEdits = createAgentEdits();
  function leasesOf(projectId: string): Leases {
    let found = leases.get(projectId);
    if (!found) {
      // A project is a workspace of one computer: itself.
      found = createLeases({
        computersOf: () => [projectId],
        onChange: () => undefined,
      });
      leases.set(projectId, found);
    }
    return found;
  }
  function linkOf(target: Project): Link {
    const link = deps.links.of(target.machineId);
    if (!link.connected()) {
      throw new AppError("MACHINE_OFFLINE", "projects:errors.machineOffline");
    }
    return link;
  }
  return {
    edits,
    gitAccess: deps.gitAccess,
    linkOf,
    /** The agent's turn in the project: at once when free, else after the holder's. */
    async take(projectId: string, agentMemberId: string): Promise<void> {
      await leasesOf(projectId).acquire(projectId, agentMemberId);
    },
    holderOf: (projectId: string) =>
      leases.get(projectId)?.holderOf(projectId, projectId),
    /** The environment as the computer's tools see it, writes recorded for the agent. */
    computerOf(target: Project, agentMemberId: string): ComputerAccess {
      return projectComputer(linkOf(target), target.id, (path, before, after) =>
        edits.record({
          projectId: target.id,
          path,
          agentMemberId,
          ...changedLines(before, after),
        }),
      );
    },
    /** The agent's turn ended: its projects go to the next in line. */
    turnEnded(agentMemberId: string): void {
      if (running(deps.db, agentMemberId)) return;
      for (const entry of leases.values()) {
        entry.leave(agentMemberId, waitEnded());
        entry.release(agentMemberId);
      }
    },
  };
}

export type ProjectAgents = ReturnType<typeof createProjectAgents>;
