import type { ProviderLimits, ProviderUsage } from "@chagent/shared";
import { and, eq, gte } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { provider, run } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { totals } from "../runs/stats.ts";

type ProviderRow = typeof provider.$inferSelect;

/** The first instant of the calendar month, in the server's time. */
export function monthStart(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

/** The tokens a provider's runs used since the month began (D-138). */
export function monthTokens(
  db: Database,
  providerId: string,
  now: Date,
): { inputTokens: number; outputTokens: number } {
  const rows = db
    .select({ usageJson: run.usageJson })
    .from(run)
    .where(
      and(eq(run.providerId, providerId), gte(run.startedAt, monthStart(now))),
    )
    .all();
  const { inputTokens, outputTokens } = totals(rows);
  return { inputTokens, outputTokens };
}

export function providerUsage(
  db: Database,
  row: ProviderRow,
  now: Date,
): ProviderUsage {
  return {
    providerId: row.id,
    monthlyTokenCap: row.monthlyTokenCap,
    inputPricePerMillion: row.inputPricePerMillion,
    outputPricePerMillion: row.outputPricePerMillion,
    ...monthTokens(db, row.id, now),
  };
}

export function setProviderLimits(
  db: Database,
  providerId: string,
  limits: ProviderLimits,
): void {
  db.update(provider).set(limits).where(eq(provider.id, providerId)).run();
}

/**
 * At its monthly cap, a provider starts no new turn (D-138). A turn already
 * going on is never cut: only its start is checked.
 */
export function requireTurnAllowed(
  db: Database,
  runId: string,
  row: ProviderRow,
  now = new Date(),
): void {
  if (row.monthlyTokenCap === null) return;
  // A new turn has no provider yet; a resumed one keeps going past the cap.
  const started = db
    .select({ providerId: run.providerId })
    .from(run)
    .where(eq(run.id, runId))
    .get();
  if (started?.providerId !== "") return;
  const used = monthTokens(db, row.id, now);
  if (used.inputTokens + used.outputTokens < row.monthlyTokenCap) return;
  throw new AppError("PROVIDER_TOKEN_CAP", "runs:errors.tokenCap", {
    params: { name: row.name, cap: String(row.monthlyTokenCap) },
  });
}
