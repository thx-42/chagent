import type { Project } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { project } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { MachineInstallDeps } from "../machines/install-on-machine.ts";
import type { MachineLinks } from "../machines/machine-links.ts";
import { type BoatDeps, bringUpBoat } from "../machines/vm/boat-project.ts";
import { requireVmHoursOn } from "../machines/vm/vm-hours.ts";
import { wakeMachine } from "../machines/vm/vm-wake.ts";
import { projectEnv } from "../projects/project-env.ts";
import { startProject } from "../projects/project-power.ts";
import type { createVault } from "../vault/vault.ts";
import { projectLink } from "./project-files-routes.ts";

/** What starting and stopping a project needs; on boat, its VM too (D-149). */
export type PowerDeps = {
  db: Database;
  vault: ReturnType<typeof createVault>;
  links?: Pick<MachineLinks, "of"> | undefined;
  logger?: Logger | undefined;
  boat: BoatDeps | undefined;
};

export function powerDepsOf(deps: {
  db: Database;
  vault: ReturnType<typeof createVault>;
  links?: Pick<MachineLinks, "of"> | undefined;
  /** Bringing up a project's boat VM: install, tunnel and provider options. */
  machineInstall?: MachineInstallDeps | undefined;
  logger?: Logger | undefined;
}): PowerDeps {
  const { db, vault, links, logger } = deps;
  const boat: BoatDeps | undefined = links && {
    db,
    vault,
    logger,
    install: deps.machineInstall ?? {},
    links,
  };
  return { db, vault, links, logger, boat };
}

function projectRowOf(db: Database, projectId: string) {
  const row = db.select().from(project).where(eq(project.id, projectId)).get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return row;
}

/**
 * Starts a project for the person who clicked: they open its variables in
 * their vault (D-155), and its boat VM is brought up or woken first.
 */
export async function startForPerson(
  deps: PowerDeps,
  who: { workspaceId: string; userId: string; projectId: string },
): Promise<Project> {
  const { db, vault, links, logger, boat } = deps;
  const row = projectRowOf(db, who.projectId);
  if (row.state === "stopped" || row.state === "error") {
    // Provider hours are capped before any VM starts or wakes (D-138).
    requireVmHoursOn(db, row.machineId, new Date());
    if (boat) {
      await bringUpBoat(boat, row, who.userId);
      await wakeMachine(boat, row.machineId, who.userId);
    }
  }
  return startProject(db, projectLink(db, links, who.projectId), row.id, {
    env: (variables) => projectEnv({ db, crypto: vault }, who, variables),
    logger,
  });
}
