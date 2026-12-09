import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { message } from "../db/schema.ts";

/**
 * What the agent is asked without anyone having typed it: it reads it, the
 * conversation does not show it.
 */
export function hiddenAsk(
  db: Database,
  threadId: string,
  by: string,
  bodyMd: string,
) {
  db.insert(message)
    .values({
      id: newId(),
      threadId,
      authorMemberId: by,
      bodyMd,
      hidden: true,
      createdAt: new Date(),
    })
    .run();
}
