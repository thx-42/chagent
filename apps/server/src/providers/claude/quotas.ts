import type { SDKRateLimitInfo } from "@anthropic-ai/claude-agent-sdk";
import type { QuotaWindow, SubscriptionQuotas } from "@chagent/shared";

/** Claude plan windows, as the SDK reports them during turns (D-040). */
const quotas = new Map<string, SubscriptionQuotas>();

function windowOf(info: SDKRateLimitInfo): QuotaWindow {
  // The SDK reports utilization as a 0-1 fraction.
  const used = (info.utilization ?? (info.status === "rejected" ? 1 : 0)) * 100;
  return {
    usedPercent: Math.min(100, Math.max(0, Math.round(used))),
    windowMinutes: info.rateLimitType === "five_hour" ? 300 : 10_080,
    resetsAt: info.resetsAt
      ? new Date(info.resetsAt * 1000).toISOString()
      : null,
  };
}

/** Keeps the 5-hour window as primary, the weekly one as secondary. */
export function noteClaudeLimit(
  providerId: string,
  info: SDKRateLimitInfo,
): void {
  const current = quotas.get(providerId) ?? { primary: null, secondary: null };
  if (info.rateLimitType === "five_hour") {
    quotas.set(providerId, { ...current, primary: windowOf(info) });
  } else if (info.rateLimitType === "seven_day") {
    quotas.set(providerId, { ...current, secondary: windowOf(info) });
  }
}

export function claudeQuotas(providerId: string): SubscriptionQuotas | null {
  return quotas.get(providerId) ?? null;
}
