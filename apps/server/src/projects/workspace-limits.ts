import type { WorkspaceLimits } from "@chagent/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { project, workspaceLimit } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { BROWSER_MEMORY_BYTES, projectsWithBrowser } from "./browser-memory.ts";

const gibibyte = 1024 ** 3;

/** What one started project takes from its workspace: its memory with its browser's. */
type Share = { name: string; memoryBytes: number; cpus: number };

export function workspaceLimitsOf(
  db: Database,
  workspaceId: string,
): WorkspaceLimits {
  const row = db
    .select()
    .from(workspaceLimit)
    .where(eq(workspaceLimit.workspaceId, workspaceId))
    .get();
  return {
    memoryBytes: row?.memoryBytes ?? null,
    cpus: row?.cpus ?? null,
    vmHours: row?.vmHours ?? null,
  };
}

export function setWorkspaceLimits(
  db: Database,
  workspaceId: string,
  limits: WorkspaceLimits,
): WorkspaceLimits {
  db.insert(workspaceLimit)
    .values({ workspaceId, ...limits })
    .onConflictDoUpdate({ target: workspaceLimit.workspaceId, set: limits })
    .run();
  return workspaceLimitsOf(db, workspaceId);
}

/** The started projects of a workspace and what each takes. */
export function sharesOf(db: Database, workspaceId: string): Share[] {
  const browsers = projectsWithBrowser(db);
  return db
    .select({
      id: project.id,
      name: project.name,
      memoryBytes: project.memoryBytes,
      cpus: project.cpus,
    })
    .from(project)
    .where(
      and(
        eq(project.workspaceId, workspaceId),
        inArray(project.state, ["running", "starting"]),
      ),
    )
    .all()
    .map((row) => ({
      name: row.name,
      cpus: row.cpus,
      memoryBytes:
        row.memoryBytes + (browsers.has(row.id) ? BROWSER_MEMORY_BYTES : 0),
    }));
}

/** What the started projects of a workspace take together. */
export function totalOf(shares: Share[]): {
  memoryBytes: number;
  cpus: number;
} {
  return shares.reduce(
    (sum, share) => ({
      memoryBytes: sum.memoryBytes + share.memoryBytes,
      cpus: sum.cpus + share.cpus,
    }),
    { memoryBytes: 0, cpus: 0 },
  );
}

const gigabytes = (bytes: number) => (Math.max(0, bytes) / gibibyte).toFixed(1);

function refusal(
  kind: "Memory" | "Cpus",
  shares: Share[],
  figures: { limit: string; free: string; needed: string },
  shareOf: (share: Share) => string,
): AppError {
  const projects = shares
    .map((share) => `${share.name} ${shareOf(share)}`)
    .join(", ");
  const key =
    shares.length === 0
      ? (`projects:errors.limit${kind}Alone` as const)
      : (`projects:errors.limit${kind}` as const);
  return new AppError("WORKSPACE_LIMIT", key, {
    params: { ...figures, projects },
  });
}

/**
 * Refuses what would take the workspace past its limits (D-138), naming its
 * started projects and their share, so the human knows what to stop.
 */
export function requireWorkspaceRoom(
  db: Database,
  workspaceId: string,
  needed: { memoryBytes: number; cpus: number },
): void {
  const limits = workspaceLimitsOf(db, workspaceId);
  if (limits.memoryBytes === null && limits.cpus === null) return;
  const shares = sharesOf(db, workspaceId);
  const used = totalOf(shares);
  if (
    limits.memoryBytes !== null &&
    used.memoryBytes + needed.memoryBytes > limits.memoryBytes
  ) {
    throw refusal(
      "Memory",
      shares,
      {
        limit: gigabytes(limits.memoryBytes),
        free: gigabytes(limits.memoryBytes - used.memoryBytes),
        needed: gigabytes(needed.memoryBytes),
      },
      (share) => gigabytes(share.memoryBytes),
    );
  }
  if (limits.cpus !== null && used.cpus + needed.cpus > limits.cpus) {
    throw refusal(
      "Cpus",
      shares,
      {
        limit: String(limits.cpus),
        free: String(Math.max(0, limits.cpus - used.cpus)),
        needed: String(needed.cpus),
      },
      (share) => String(share.cpus),
    );
  }
}
