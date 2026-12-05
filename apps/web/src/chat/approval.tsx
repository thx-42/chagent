import {
  isComputerToolName,
  isMcpToolName,
  type ToolCall,
  type ToolDecision,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { ToolArguments } from "./tool-arguments.tsx";
import { ToolTitle } from "./tool-title.tsx";
import { toolView } from "./tool-view.ts";

/** A call waiting for a human, docked on the input that can say why not. */
export function Approval({
  call,
  agentName,
  onDecide,
}: {
  call: ToolCall;
  agentName: string;
  onDecide: (decision: ToolDecision["decision"]) => Promise<void>;
}) {
  const { t } = useTranslation("chat");
  const [busy, setBusy] = useState(false);
  async function decide(decision: ToolDecision["decision"]) {
    setBusy(true);
    try {
      await onDecide(decision);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label={t("approval.label")}
      className="mb-1 grid gap-2 rounded-sm border border-l-4 border-line border-l-warn bg-bg p-3"
    >
      <p className="text-sm font-bold text-warn">
        {isComputerToolName(call.toolName)
          ? t(`approval.ask.${call.toolName}`, { name: agentName })
          : t("approval.ask.mcp", { name: agentName })}
      </p>
      {call.guard === undefined ? null : (
        <div className="grid gap-1 rounded-sm bg-surface p-2 text-sm">
          <p className="font-bold text-danger">{t("approval.guard")}</p>
          <p>{t("approval.guardWhy")}</p>
          <p className="whitespace-pre-wrap text-muted">{call.guard}</p>
        </div>
      )}
      <ToolTitle view={toolView(call)} />
      <ToolArguments call={call} />
      {call.confirmation === undefined ? null : (
        <div className="grid gap-1 text-sm">
          <p>{t("approval.serverAsks")}</p>
          <p className="max-h-32 overflow-auto whitespace-pre-wrap text-muted">
            {call.confirmation}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void decide("allow")}>
          {t("approval.allow")}
        </Button>
        {/* A doubt is about this call alone: nothing to grant for good. */}
        {call.guard === undefined ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void decide("always")}
          >
            {t(
              isMcpToolName(call.toolName)
                ? "approval.alwaysTool"
                : "approval.always",
            )}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          className="text-danger"
          disabled={busy}
          onClick={() => void decide("deny")}
        >
          {t("approval.deny")}
        </Button>
      </div>
    </section>
  );
}
