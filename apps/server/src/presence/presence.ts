import type { MemberStatus, PresenceChoice } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { presenceChoice } from "../db/schema.ts";

/** Background tabs may only run their timers once a minute. */
const goneAfterMs = 150_000;
const idleAfterMs = 10 * 60_000;

type Seen = { seenAt: number; activeAt: number };

export function choiceOf(db: Database, userId: string): PresenceChoice {
  return (
    db
      .select({ choice: presenceChoice.choice })
      .from(presenceChoice)
      .where(eq(presenceChoice.userId, userId))
      .get()?.choice ?? "online"
  );
}

/**
 * Who is there. What a human picked is stored; whether a page of theirs is
 * open only lives as long as the server.
 */
export function createPresence(db: Database, now: () => number = Date.now) {
  const seen = new Map<string, Seen>();

  /** Their status as they see it: invisible stays invisible. */
  function ownStatus(userId: string): MemberStatus {
    const entry = seen.get(userId);
    if (!entry || now() - entry.seenAt > goneAfterMs) return "offline";
    const choice = choiceOf(db, userId);
    if (choice === "invisible") return "offline";
    if (choice !== "online") return choice;
    return now() - entry.activeAt >= idleAfterMs ? "idle" : "online";
  }

  return {
    status: ownStatus,
    /** An open page reports in; several pages share their last activity. */
    beat(userId: string, active: boolean): void {
      const at = now();
      const known = seen.get(userId);
      // A page that just opened was put there by someone.
      const fresh = !known || at - known.seenAt > goneAfterMs;
      seen.set(userId, {
        seenAt: at,
        activeAt: active || fresh ? at : known.activeAt,
      });
    },
    choose(userId: string, choice: PresenceChoice): void {
      db.insert(presenceChoice)
        .values({ userId, choice })
        .onConflictDoUpdate({ target: presenceChoice.userId, set: { choice } })
        .run();
    },
  };
}

export type Presence = ReturnType<typeof createPresence>;
