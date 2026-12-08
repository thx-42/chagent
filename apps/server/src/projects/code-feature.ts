import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { workspace } from "../db/schema.ts";

/** Whether the workspace uses the code mode: its projects, sessions and machines (D-184). */
export function codeEnabled(db: Database, workspaceId: string): boolean {
  return (
    db
      .select({ on: workspace.codeEnabled })
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .get()?.on ?? false
  );
}

export function setCodeEnabled(
  db: Database,
  workspaceId: string,
  on: boolean,
): void {
  db.update(workspace)
    .set({ codeEnabled: on })
    .where(eq(workspace.id, workspaceId))
    .run();
}
