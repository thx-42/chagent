import { type Locale, toLocale } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { workspace } from "../db/schema.ts";

/** The language of a workspace: texts chagent writes into it use it. */
export function workspaceLocale(
  db: Pick<Database, "select">,
  workspaceId: string,
): Locale {
  const row = db
    .select({ locale: workspace.locale })
    .from(workspace)
    .where(eq(workspace.id, workspaceId))
    .get();
  return toLocale(row?.locale);
}
