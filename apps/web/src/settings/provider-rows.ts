import type {
  Provider,
  ProviderUsage,
  ProviderUsageList,
} from "@chagent/shared";
import {
  compactTokens,
  dollars,
  estimateDollars,
  monthTokens,
} from "./limits-model.ts";
import { percent } from "./resources-model.ts";

/** What a row of the providers' table shows of the month (D-159). */
export type UsageFigures = {
  /** "4 M"; null without a cap. */
  cap: string | null;
  /** The month's tokens, "1,8 M". */
  tokens: string;
  /** "18 $"; null without a price. */
  cost: string | null;
  /** How full the bar is, 0 without a cap. */
  percent: number;
};

export function usageFigures(
  usage: ProviderUsage,
  locale: string,
): UsageFigures {
  const used = monthTokens(usage);
  const cap = usage.monthlyTokenCap;
  const cost = estimateDollars(usage);
  return {
    cap: cap === null ? null : compactTokens(cap, locale),
    tokens: compactTokens(used, locale),
    cost: cost === null ? null : dollars(cost, locale),
    percent: cap === null ? 0 : percent(used, cap),
  };
}

export type ProviderRow = {
  provider: Provider;
  /** Unknown until the usage is read. */
  usage: ProviderUsage | null;
  figures: UsageFigures | null;
};

/** One row per provider, with its month when the usage has come. */
export function providerRows(
  providers: readonly Provider[],
  list: ProviderUsageList | undefined,
  locale: string,
): ProviderRow[] {
  return providers.map((provider) => {
    const usage =
      list?.providers.find((entry) => entry.providerId === provider.id) ?? null;
    return {
      provider,
      usage,
      figures: usage === null ? null : usageFigures(usage, locale),
    };
  });
}
