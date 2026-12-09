import type { Run } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { Button } from "../ui/button.tsx";

/** A spent subscription quota, as the server words it; its brand's logo. */
export function quotaBrand(error: string | null): "openai" | "claude" | null {
  // The text is written in the workspace language; brand names and "quota" stay as is.
  if (error === null || !/quota/i.test(error)) return null;
  if (error.includes("ChatGPT")) return "openai";
  if (error.includes("Claude")) return "claude";
  return null;
}

function interruption(run: Run): string {
  if (run.status === "cancelled") return i18n.t("chat:runNotice.cancelled");
  if (run.status === "interrupted") {
    return i18n.t("chat:runNotice.interrupted");
  }
  return run.error ?? i18n.t("chat:runNotice.failed");
}

/** Says why an answer stopped, and offers another turn when it is the latest. */
export function RunNotice({
  run,
  retryable,
  onRetry,
  agentId,
}: {
  run: Run;
  retryable: boolean;
  onRetry: (runId: string) => Promise<void>;
  /** Links a spent quota to the agent's model tab. */
  agentId?: string | undefined;
}) {
  const { t } = useTranslation("chat");
  if (["running", "waiting", "done"].includes(run.status)) return null;
  const quota = run.status === "error" ? quotaBrand(run.error) : null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 rounded-sm border border-line bg-raised px-3 py-1.5 text-[13px]">
      {quota === null ? null : <BrandLogo brand={quota} />}
      <span>{interruption(run)}</span>
      {quota !== null && agentId !== undefined ? (
        <Link
          to="/agents/$agentId"
          params={{ agentId }}
          search={{ tab: "model" }}
          className="text-xs font-semibold text-accent underline"
        >
          {t("runNotice.changeModel")}
        </Link>
      ) : null}
      {retryable ? (
        <Button
          variant="ghost"
          className="min-h-0 px-1 py-0 text-xs underline"
          onClick={() => void onRetry(run.id)}
        >
          {t("runNotice.retry")}
        </Button>
      ) : null}
    </div>
  );
}
