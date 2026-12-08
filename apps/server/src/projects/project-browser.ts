import type { ProjectBrowserPage } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { SpawnerLink } from "../computers/link.ts";
import type { Database } from "../db/database.ts";
import { project } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import {
  BROWSER_MEMORY_BYTES,
  browserRuns,
  forgetBrowser,
  markBrowser,
} from "./browser-memory.ts";
import { noRoom, roomOn } from "./project-power.ts";
import { requireWorkspaceRoom } from "./workspace-limits.ts";

type Link = Pick<SpawnerLink, "request">;

/** The machine of a running project; its browser needs it running. */
function runningMachine(
  db: Database,
  projectId: string,
): { machineId: string; workspaceId: string } {
  const row = db
    .select({
      state: project.state,
      machineId: project.machineId,
      workspaceId: project.workspaceId,
    })
    .from(project)
    .where(eq(project.id, projectId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  if (row.state !== "running") {
    throw new AppError("PROJECT_NOT_RUNNING", "projects:errors.notRunning");
  }
  return row;
}

/** Starts the project's browser (D-142); its 1 GB counts while it runs (D-138). */
export async function startBrowser(
  db: Database,
  link: Link,
  projectId: string,
): Promise<void> {
  const { machineId, workspaceId } = runningMachine(db, projectId);
  if (!browserRuns(db, projectId)) {
    const { free } = roomOn(db, machineId);
    if (BROWSER_MEMORY_BYTES > free) throw noRoom(free, BROWSER_MEMORY_BYTES);
    requireWorkspaceRoom(db, workspaceId, {
      memoryBytes: BROWSER_MEMORY_BYTES,
      cpus: 0,
    });
  }
  markBrowser(db, projectId, machineId);
  try {
    await link.request({ type: "project.browser.start", projectId });
  } catch (error) {
    forgetBrowser(db, projectId);
    throw error;
  }
}

export async function stopBrowser(
  db: Database,
  link: Link,
  projectId: string,
): Promise<void> {
  await link.request({ type: "project.browser.stop", projectId });
  forgetBrowser(db, projectId);
}

/** Opens a page in the running browser, at a desktop or phone width. */
export async function openBrowserPage(
  db: Database,
  link: Link,
  projectId: string,
  page: ProjectBrowserPage,
): Promise<void> {
  runningMachine(db, projectId);
  await link.request({ type: "project.browser.open", projectId, ...page });
}
