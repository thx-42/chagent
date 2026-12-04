import { isMcpToolName, mcpToolLabel, type ToolCall } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { currentLocale, i18n } from "../i18n/i18n.ts";

const marks: Record<ToolCall["status"], { sign: string; tone: string }> = {
  pending: { sign: "?", tone: "text-warn" },
  running: { sign: "…", tone: "text-muted" },
  done: { sign: "✓", tone: "text-ok" },
  error: { sign: "✗", tone: "text-danger" },
  denied: { sign: "⊘", tone: "text-muted" },
};

export function toolSummary(call: Pick<ToolCall, "toolName" | "summary">) {
  if (call.toolName === "bash") return `$ ${call.summary}`;
  if (isMcpToolName(call.toolName)) {
    return [mcpToolLabel(call.toolName), call.summary]
      .filter(Boolean)
      .join(" ");
  }
  const key =
    call.toolName === "read_file" ? "chat:tool.read" : "chat:tool.write";
  return i18n.t(key, { summary: call.summary });
}

function duration(call: ToolCall): string | undefined {
  if (call.endedAt === null) return undefined;
  const ms = Date.parse(call.endedAt) - Date.parse(call.startedAt);
  if (!Number.isFinite(ms)) return undefined;
  const value = new Intl.NumberFormat(currentLocale(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ms / 1000);
  return i18n.t("chat:tool.seconds", { value });
}

/** One action of the agent, unfolded to see its output. */
export function ToolLine({ call }: { call: ToolCall }) {
  const { t } = useTranslation("chat");
  const mark = marks[call.status];
  const label = t(`tool.status.${call.status}.label`);
  const took = duration(call);
  return (
    <details className="rounded-sm border border-line bg-surface">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2">
        <span className={mark.tone} role="img" aria-label={label}>
          {mark.sign}
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-xs">
          {toolSummary(call)}
        </code>
        {call.exitCode !== null && call.exitCode !== 0 ? (
          <span className="font-mono text-xs text-danger">
            {t("tool.exitCode", { code: call.exitCode })}
          </span>
        ) : null}
        {took === undefined ? null : (
          <span className="text-xs text-muted">{took}</span>
        )}
      </summary>
      <pre className="max-h-80 overflow-auto bg-sunken px-3 py-2 font-mono text-xs whitespace-pre-wrap">
        {call.output ?? label}
      </pre>
    </details>
  );
}
